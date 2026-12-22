import postgres from "npm:postgres@3.4.7";
import { db, env, json } from "./services.ts";
import { sendEmail } from "./delivery.ts";

export const sql = postgres(env("SUPABASE_DB_URL"), {
  prepare: false,
  max: 2,
  idle_timeout: 10,
  connect_timeout: 10,
});
export type Tx = postgres.TransactionSql;
export class Denied extends Error {}
export const failure = (e: unknown) =>
  e instanceof Denied
    ? json({ error: e.message }, 403)
    : json({ error: "Unable to confirm this request. Please retry." }, 503);
export async function identity(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
  const {
    data: { user },
    error,
  } = await db().auth.getUser(token);
  if (error || !user?.email_confirmed_at || !user.email)
    throw new Denied("Sign in with a verified email.");
  const claims = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")), (c) =>
        c.charCodeAt(0),
      ),
    ),
  );
  if (!claims.session_id || claims.sub !== user.id) throw new Denied("Sign in again.");
  return {
    id: user.id,
    email: user.email,
    sid: String(claims.session_id),
    password: claims.amr?.some((m: { method: string }) => m.method === "password") === true,
  };
}
export type Actor = Awaited<ReturnType<typeof identity>>;
export async function bind(tx: Tx, u: Actor, staff = true) {
  await tx`select set_config('request.jwt.claim.sub',${u.id},true),set_config('request.jwt.claims',${JSON.stringify({ sub: u.id, session_id: u.sid })},true)`;
  const [p] =
    await tx`select public.imaging_authenticated() ok from public.profiles where id=${u.id} and status='active'`;
  if (!p || (staff && !p.ok)) throw new Denied("Verify your email to continue.");
  return p.ok as boolean;
}
export async function password(u: Actor, value: string) {
  if (!value) throw new Denied("Enter your current password.");
  const client = db();
  const { data, error } = await client.auth.signInWithPassword({ email: u.email, password: value });
  if (error || data.user?.id !== u.id) throw new Denied("Check your password.");
  await client.auth.signOut({ scope: "local" });
}
export async function imagingKey(purpose: "report" | "otp") {
  const [row] =
    await sql`select decrypted_secret as value from vault.decrypted_secrets where name=${"healthprovida_imaging_" + purpose + "_v1"}`;
  if (!row?.value) throw new Error("Imaging key not configured");
  return String(row.value);
}
async function digest(u: Actor, purpose: string, scope: string, code: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(await imagingKey("otp")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        bytes.encode([u.id, u.sid, purpose, scope, code].join("/")),
      ),
    ),
  ).join(".");
}
// One active challenge per account and purpose. Failed attempts must commit even if access fails.
export async function challenge(
  u: Actor,
  purpose: string,
  scope: string,
  code?: string,
  resend = false,
) {
  const send = code === undefined;
  if (send && (!Deno.env.get("RESEND_API_KEY") || !Deno.env.get("RESEND_FROM")))
    throw new Denied(
      "Email verification is unavailable. Contact Health Provida support or try again later.",
    );
  const pin = send
    ? String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0")
    : code;
  const hash = await digest(u, purpose, scope, pin);
  const state = await sql.begin(async (tx) => {
    await tx`insert into imaging_private.challenges(actor,purpose,scope,session_id) values(${u.id},${purpose},${scope},${u.sid}) on conflict do nothing`;
    const [c] = await tx`select *,locked_until>now() locked,sent>now()-interval '10 minutes' live,
   sent>now()-interval '60 seconds' recent,window_start<=now()-interval '1 hour' reset
   from imaging_private.challenges where actor=${u.id} and purpose=${purpose} for update`;
    if (c.locked) return "Locked for 15 minutes after five attempts.";
    const same = c.session_id === u.sid && c.scope === scope;
    if (send) {
      if (!resend && same && c.live && c.digest) return "issued";
      if (c.recent || (!c.reset && c.sends >= 5))
        return "Wait a minute before resending. The limit is five emails per hour.";
      await tx`update imaging_private.challenges set scope=${scope},session_id=${u.sid},digest=${hash},sent=now(),
     sends=case when ${c.reset} then 1 else sends+1 end,window_start=case when ${c.reset} then now() else window_start end,
     attempts=case when locked_until<=now() then 0 else attempts end,locked_until=null where actor=${u.id} and purpose=${purpose}`;
      return "send";
    }
    if (!same || !c.live || !c.digest) return "Request a new code.";
    if (!/^\d{6}$/.test(pin) || hash !== c.digest) {
      await tx`update imaging_private.challenges set attempts=attempts+1,locked_until=case when attempts>=4 then now()+interval '15 minutes' end,
     digest=case when attempts>=4 then null else digest end where actor=${u.id} and purpose=${purpose}`;
      return c.attempts >= 4
        ? "Locked for 15 minutes after five attempts."
        : "Incorrect code. Try again.";
    }
    await tx`delete from imaging_private.challenges where actor=${u.id} and purpose=${purpose}`;
    return "verified";
  });
  if (state === "send") {
    try {
      await sendEmail(
        u.email,
        "Your Health Provida code",
        "<p>Enter <strong>" + pin + "</strong> within 10 minutes. Do not share this code.</p>",
      );
    } catch (e) {
      await sql`update imaging_private.challenges set digest=null where actor=${u.id} and purpose=${purpose} and digest=${hash}`;
      throw e;
    }
  } else if (state !== "issued" && state !== "verified") throw new Denied(state);
  return state === "verified";
}
