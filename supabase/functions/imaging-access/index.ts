import { bind, challenge, Denied, failure, identity, password, sql } from "../_shared/imaging.ts";
import { cors, json } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    const { action, code, currentPassword, recovery, resend } = await req.json();
    if (action === "logout") {
      await sql`delete from imaging_private.sessions where actor=${u.id} and session_id=${u.sid}`;
      return json({ ok: true });
    }
    const ok = await sql.begin((tx) => bind(tx, u, false));
    if (action === "status" || action === "active") {
      if (ok && action === "active")
        await sql`update imaging_private.sessions set last_active=now() where actor=${u.id} and session_id=${u.sid} and last_active>now()-interval '12 hours'`;
      return json({ ok, needsPassword: !u.password });
    }
    if (!["send", "verify"].includes(action)) return json({ error: "Invalid action" }, 400);
    const purpose = recovery ? "recovery" : "staff";
    if (action === "send") {
      if (!u.password && !recovery) await password(u, currentPassword);
      await challenge(u, purpose, "portal", undefined, resend === true);
      return json({ sent: true });
    }
    if (!(await challenge(u, purpose, "portal", String(code ?? ""))))
      throw new Denied("Verify the code.");
    if (!recovery)
      await sql`insert into imaging_private.sessions(actor,session_id) values(${u.id},${u.sid}) on conflict(actor,session_id) do update set last_active=now()`;
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
});
