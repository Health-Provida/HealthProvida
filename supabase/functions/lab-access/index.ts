import { bind, challenge, Denied, failure, identity, password, sql } from "../_shared/imaging.ts";
import { cors, json } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    const { action, code, resend, currentPassword, bank, account, org } = await req.json();
    if (action === "logout") {
      await sql`delete from lab_private.sessions where actor=${u.id} and session_id=${u.sid}`;
      return json({ ok: true });
    }
    await sql.begin((tx) => bind(tx, u, false));
    if (action === "active") {
      const rows =
        await sql`update lab_private.sessions set last_active=now() where actor=${u.id} and session_id=${u.sid} and last_active>now()-interval '12 hours' returning actor`;
      return json({ ok: !!rows.length });
    }
    if (action === "bank") {
      if (!/^\d{10}$/.test(account) || !String(bank ?? "").trim())
        throw new Denied("Check the bank and account number.");
      await password(u, currentPassword);
      const scope = JSON.stringify([org, bank, account]);
      const checkOwner = async () =>
        sql.begin(async (tx) => {
          await bind(tx, u, false);
          const [a] = await tx`select lab_private.member(${org},null,true) allowed`;
          if (!a.allowed) throw new Denied("Owner access required.");
        });
      await checkOwner();
      if (!(await challenge(u, "lab-bank", scope, code || undefined))) return json({ sent: true });
      await sql.begin(async (tx) => {
        await bind(tx, u, false);
        const [owner] = await tx`select lab_private.member(${org},null,true) allowed`;
        if (!owner.allowed) throw new Denied("Owner access required.");
        await tx`insert into lab_private.bank(org,actor,bank,account) values(${org},${u.id},${bank},${account})`;
        await tx`select public.log_lab_activity(${org},'bank change','bank')`;
      });
      return json({ sent: !code });
    }
    if (!u.password || !["send", "verify"].includes(action))
      throw new Denied("Sign in with your password.");
    if (action === "send") {
      await challenge(u, "lab-login", "portal", undefined, resend === true);
      return json({ sent: true });
    }
    if (!(await challenge(u, "lab-login", "portal", String(code ?? ""))))
      throw new Denied("Verify your email.");
    await sql`insert into lab_private.sessions(actor,session_id) values(${u.id},${u.sid}) on conflict(actor,session_id) do update set last_active=now()`;
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
});
