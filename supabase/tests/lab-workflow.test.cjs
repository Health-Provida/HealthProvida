const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./lab-fixture.cjs");
const fs = require("node:fs");
test("lab verification, booking, chain of custody and private delivery", async (t) => {
  const db = await fixture();
  t.after(() => db.close());
  async function run(sql, args = []) {
    try {
      return (await db.query(sql, args)).rows[0];
    } catch (e) {
      console.error(e.message, e.where, e.internalQuery);
      throw Error(e.message);
    }
  }
  const id = (n) => "00000000-0000-0000-0000-00000000000" + n;
  async function actor(n) {
    await run("select set_config('request.jwt.claim.sub',$1,false)", [id(n)]);
  }
  const value = async (s, ...a) => (await run("select " + s + " as v", a)).v;
  const fails = (s, ...a) => assert.rejects(db.query("select " + s, a));
  try {
    await db.exec(fs.readFileSync("supabase/tests/lab_application_approval.sql", "utf8"));
  } catch (e) {
    console.error(e.message, e.where, e.internalQuery);
    throw Error(e.message);
  }
  const hours = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [i + 1, { open: "00:00", close: "23:59" }]),
  );
  const day = await value("(now() at time zone 'Africa/Lagos')::date::text");
  const org = async (n) => {
    await actor(n);
    const lab = await value("(select coalesce(max(id),0)+1 from lab_organizations)");
    const { id: org } = await run(
      "insert into lab_organizations(owner_id,name,slug,is_verified,email) values($1,'Lab',$2,true,'lab@example.invalid') returning id",
      [id(n), String(lab)],
    );
    const { id: branch } = await run(
      "insert into lab_branches(lab_id,name,address) values($1,'Main','Lagos') returning id",
      [org],
    );
    await run("insert into lab_staff(lab_id,user_id,role) values($1,$2,'lab_admin')", [org, id(n)]);
    const manage = (action, p) =>
      value("lab_manage($1,$2,$3)", org, action, JSON.stringify({ branch, ...p }));
    const schedule = (method, mode) =>
      manage("schedule", {
        method,
        mode,
        hours,
        capacity: 1,
        notice: 0,
        buffer: 15,
        paused: false,
        fee: 500,
        areas: ["Ikeja"],
        blackouts: [],
      });
    for (const method of ["walkin", "home"]) {
      await schedule(method, "instant");
      for (let i = 1; i <= 2; i++) {
        const row = await run("select id from lab_test_catalog where lab_id=$1 and name=$2", [
          org,
          "Test " + i,
        ]);
        await manage("price", {
          test: row?.id,
          method,
          name: "Test " + i,
          category: "Lab",
          price: i * 1000,
          price_type: "fixed",
          master: i,
          duration: 30,
          turnaround: 12,
          active: true,
        });
      }
    }
    const tests = (
      await db.query("select id from lab_test_catalog where lab_id=$1 order by id", [org])
    ).rows.map((x) => Number(x.id));
    return { org, branch, tests, schedule, manage };
  };
  const a = await org(1),
    b = await org(2);
  await actor(3);
  const deadlines =
    await run(`select lab_private.reply_deadline('{"1":{"open":"09:00","close":"17:00"},"2":{"open":"09:00","close":"17:00"}}','2026-12-21 16:30+01',60) e,
 lab_private.reply_deadline('{"1":{"open":"09:00","close":"17:00"},"2":{"open":"09:00","close":"17:00"}}','2026-12-21 16:30+01',120) d`);
  assert.equal(deadlines.e.toISOString(), "2026-12-22T08:30:00.000Z");
  assert.equal(deadlines.d.toISOString(), "2026-12-22T09:30:00.000Z");
  const basket = (xs) => "{" + xs.join(",") + "}";
  await fails("lab_private.quote($1,'home',$2)", a.branch, basket([a.tests[0], b.tests[1]]));
  const reserve = async (method, offset = 0) => {
    const data = await value(
      "lab_slots($1,$2,$3,$4::date+1)",
      a.branch,
      method,
      basket(a.tests),
      day,
    );
    return value(
      "lab_reserve($1,$2,$3,$4,'1 test road','Ikeja','Evening',$5)",
      a.branch,
      method,
      basket(a.tests),
      data.slots[20 + offset],
      JSON.stringify(data.quote),
    );
  };
  const hold = (v, amount = 350000) =>
    value("to_jsonb(begin_lab_checkout($1,$2,$3))", id(3), v, amount);
  const v = await reserve("home"),
    other = await reserve("home", 1);
  const p = await hold(v);
  assert.equal(p.snapshot.total * 100, p.amount_kobo);
  await fails("begin_lab_checkout($1,$2,350000)", id(3), other);
  const settle = () => value("to_jsonb(settle_lab_checkout($1,350000,'NGN',true))", p.reference);
  await settle();
  await settle();
  const rec = await value("(select to_jsonb(v) from lab_private.visits v where id=$1)", v);
  const oid = rec.order_id;
  assert.equal(await value("(select count(*)::int from lab_orders)"), 1);
  assert.equal(await value("(select count(*)::int from lab_order_tests)"), 2);
  await actor(2);
  await fails("lab_transition($1,'new','accept')", oid);
  await actor(1);
  const advance = (stage, action, details = {}) =>
    value("lab_transition($1,$2,$3,$4)", oid, stage, action, JSON.stringify(details));
  await advance("new", "accept");
  await advance("awaiting_sample", "assign", { collector: id(1) });
  const workspace = () => value("lab_workspace($1)", a.org);
  const samples = (await workspace()).samples;
  assert.equal(samples.length, 2);
  await run(
    "update lab_orders set collection_date=(now() at time zone 'Africa/Lagos')::date where id=$1",
    [oid],
  );
  await fails(
    "lab_transition($1,'awaiting_sample','checkin',$2)",
    oid,
    JSON.stringify({ branch: b.branch, code: rec.code }),
  );
  await advance("awaiting_sample", "checkin", { branch: a.branch, code: rec.code });
  assert.ok((await workspace()).samples.every((s) => s.status === "awaiting"));
  await fails(
    "lab_transition($1,'awaiting_sample','process',$2)",
    oid,
    JSON.stringify({ sample: samples[1].id }),
  );
  for (const [i, s] of samples.entries()) {
    const stage = i ? "processing" : "awaiting_sample";
    await advance(stage, "collect", { sample: s.id, reference: "REF" + s.id });
    if (!i)
      assert.equal((await workspace()).samples.filter((x) => x.status === "collected").length, 1);
    await advance(stage, "process", { sample: s.id });
  }
  const reports = (await workspace()).results;
  assert.equal(reports.length, 2);
  for (const [i, r] of reports.entries()) {
    const path = a.org + "/" + r.id + "/test.bin";
    const publish = "save_lab_report($1,'','', '[]',$2,$3)";
    await fails(publish, r.id, path, r.updated_at);
    await run("insert into storage.objects values('lab-private',$1)", [path]);
    await fails(publish, r.id, path, "2020-01-01");
    await value(publish, r.id, path, r.updated_at);
    await fails(publish, r.id, path, r.updated_at);
    await actor(3);
    assert.equal(await value("(select count(*)::int from my_lab_reports())"), i ? 2 : 0);
    await actor(1);
  }
  assert.equal(
    await value("(select count(*)::int from lab_private.jobs where kind='Result ready')"),
    1,
  );
  assert.equal(
    await value("(select count(*)::int from lab_private.events where event='lab_order_completed')"),
    1,
  );
  await a.manage("summary", {});
  const edge = require("./lab-edge.cjs")(db);
  const result = reports[0].id;
  await run(
    "insert into lab_private.reports(result,path,iv,uploader) values($1,'private','iv',$2)",
    [result, id(1)],
  );
  await run("insert into clinics(id,owner_id) values(2,$1)", [id(4)]);
  await run("insert into appointments values(gen_random_uuid(),2,$1,'confirmed')", [id(3)]);
  assert.equal((await edge(id(2), result, "download")).status, 403);
  assert.equal((await edge(id(3), result, "download")).status, 403);
  assert.equal((await edge(id(3), result, "send")).status, 200);
  const opened = await edge(id(3), result, "open", { code: "123456" });
  assert.equal(opened.status, 200);
  assert.match(opened.headers.get("cache-control"), /no-store/);
  assert.equal((await edge(id(3), result, "open", { code: "123456" })).status, 403);
  assert.equal(await value("(select count(*)::int from lab_activity_log where action='open')"), 1);
  const grant = await edge(id(3), result, "share", { provider: "4@example.invalid" });
  assert.equal(grant.status, 200);
  assert.equal((await edge(id(4), result, "download")).status, 200);
  await edge(id(3), result, "revoke", { share: (await grant.json()).id });
  assert.equal((await edge(id(4), result, "download")).status, 403);
  await run("update lab_results set published_at=now()-interval '8 days' where id=$1", [result]);
  assert.equal((await edge(id(3), result, "send", { release: oid })).status, 403);
  await actor(3);
  const walk = await reserve("walkin"),
    walk2 = await reserve("walkin");
  const first = await hold(walk, 300000);
  await fails("begin_lab_checkout($1,$2,300000)", id(3), walk2);
  await run("update lab_checkouts set expires_at=now()-interval '1 second' where reference=$1", [
    first.reference,
  ]);
  const replacement = await hold(walk2, 300000);
  await value("settle_lab_checkout($1,300000,'NGN',true)", replacement.reference);
  for (let i = 0; i < 2; i++)
    await value("settle_lab_checkout($1,300000,'NGN',true)", first.reference);
  assert.equal(
    await value(
      "(select count(*)::int from lab_private.refunds where reference=$1)",
      first.reference,
    ),
    1,
  );
  await actor(5);
  assert.ok((await value("lab_admin('summary')")).settlements.length >= 1);
  await actor(3);
  assert.equal((await db.query("select * from my_lab_visits()")).rows.length >= 2, true);
  assert.equal((await value("lab_application('load')")).application, null);
  await actor(1);
  await fails(
    "lab_manage($1,'schedule',$2)",
    a.org,
    JSON.stringify({
      branch: a.branch,
      method: "walkin",
      hours: { 1: { open: "01:00", close: "02:00" } },
      mode: "instant",
      capacity: 1,
      notice: 0,
      buffer: 0,
      paused: false,
      areas: [],
      blackouts: [],
    }),
  );
  await actor(3);
  // A variable quote and collection method need explicit patient agreement.
  await actor(1);
  await a.schedule("walkin", "request");
  await run("update lab_private.offers set price_type='from' where test=$1", [a.tests[0]]);
  await actor(3);
  const changed = await reserve("walkin", 24);
  await actor(1);
  await fails("lab_respond($1,'accept')", changed);
  const change = JSON.stringify({ [a.tests[0]]: 1250 });
  await value(
    "lab_respond($1,'propose',(select starts from lab_private.visits where id=$1),null,700,$2,'home')",
    changed,
    change,
  );
  await actor(3);
  await fails("lab_respond($1,'accept')", changed);
  await value("lab_respond($1,'accept',home_address=>'1 Road',home_district=>'Ikeja')", changed);
  const revised = await hold(changed, 395000);
  assert.equal(revised.snapshot.total, 3950);
  await run("update lab_private.offers set price_type='fixed' where test=$1", [a.tests[0]]);
  await actor(1);
  const assignment = { email: "7@example.invalid", branch: a.branch, role: "lab_technician" };
  await a.manage("staff", assignment);
  await actor(7);
  assert.equal((await workspace()).tests, null);
  await fails("lab_manage($1,'summary')", a.org);
  await fails("lab_workspace($1)", b.org);
  await run(
    "update lab_private.sessions set last_active=now()-interval '12 hours' where actor=$1",
    [id(7)],
  );
  await fails("lab_workspace($1)", a.org);
  for (const method of ["walkin", "home"]) {
    await actor(1);
    await a.schedule(method, "request");
    await actor(3);
    const req = await reserve(method, 12);
    await run("update lab_private.visits set escalate_at=now()-interval '1 minute' where id=$1", [
      req,
    ]);
    await db.exec("select lab_private.tick();select lab_private.tick()");
    assert.equal(
      await value("(select count(*)::int from lab_private.tasks where visit=$1)", req),
      1,
    );
    await actor(1);
    await value(
      "lab_respond($1,'propose',(select starts from lab_private.visits where id=$1))",
      req,
    );
    await run("update lab_private.visits set deadline=now()-interval '1 minute' where id=$1", [
      req,
    ]);
    await db.exec("select lab_private.tick()");
    await actor(3);
    await value("lab_respond($1,'accept')", req);
    await hold(req, method === "walkin" ? 300000 : 350000);
    const exp = await reserve(method, 25);
    await run("update lab_private.visits set deadline=now(),escalate_at=now() where id=$1", [exp]);
    await db.exec("select lab_private.tick();select lab_private.tick()");
    await actor(1);
    await fails("lab_respond($1,'accept')", exp);
  }
});
