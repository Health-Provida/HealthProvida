const fixture = require("../supabase/tests/hmo-fixture.cjs");
const fs = require("node:fs");
const path = require("node:path");
async function seed(email) {
  const ctx = await fixture();
  const { db, uid } = ctx;
  await db.exec(`
 truncate hmo_booking_links,hmo_plan_providers,hmo_plans,hmo_staff,clinic_hmos,clinic_specialties,appointments,clinics;
 create domain practitioner_type as text;
 create domain appointment_status as text;
 alter table clinics add column practice_type text,alter column id add generated always as identity;
 alter table appointments alter column id set default gen_random_uuid();
 update profiles set full_name='Ada Test' where id='${uid(1)}';
 update hmos set name='HealthProvida Sandbox HMO' where id=1;
 insert into hmo_staff(user_id,hmo_id,job_title) values('${uid(1)}',1,'Relationship manager');
 set demo.user_id='${uid(1)}';
 set demo.hmo_id='1';
 `);
  await db.query("update auth.users set email=$1 where id=$2", [email, uid(1)]);
  await db.exec(
    fs.readFileSync(
      path.join(__dirname, "../supabase/seeds/hmo_demo.sql"),
      "utf8",
    ),
  );
  return ctx;
}
module.exports = function demo(id, env) {
  let store;
  return async (req, res) => {
    res.setHeader("content-type", "application/json");
    res.setHeader("cache-control", "no-store");
    try {
      const token = req.headers.authorization;
      if (req.method !== "POST" || !token?.startsWith("Bearer "))
        throw Error("Sign in required");
      const response = await fetch(env.VITE_SUPABASE_URL + "/auth/v1/user", {
        headers: {
          apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: token,
        },
      });
      if (!response.ok) throw Error("Invalid login");
      const user = await response.json();
      if (user.id !== id) throw Error("Not the demo account");
      const { aal } = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 20000) throw Error("Too large");
      }
      const { name, args: a } = JSON.parse(body);
      const calls = {
        hmo_can_sign_in: ["select hmo_can_sign_in() as result", []],
        hmo_workspace: [
          "select hmo_workspace($1,$2,$3) as result",
          [a.p_start, a.p_end, a.p_reference],
        ],
        hmo_update_profile: [
          "select hmo_update_profile($1,$2) as result",
          [a.p_name, a.p_title],
        ],
        hmo_contact_support: [
          "select hmo_contact_support($1,$2) as result",
          [a.p_subject, a.p_message],
        ],
      };
      if (!Object.hasOwn(calls, name)) throw Error("Unsupported operation");
      store ??= seed(user.email);
      const { run } = await store;
      const [sql, params] = calls[name];
      res.end(
        JSON.stringify({
          data: await run(1, sql, params, aal || "aal1"),
          error: null,
        }),
      );
    } catch (err) {
      console.error("Demo request failed:", err.message);
      res.statusCode = 403;
      res.end(JSON.stringify({ error: "Demo unavailable" }));
    }
  };
};
module.exports.seed = seed;
