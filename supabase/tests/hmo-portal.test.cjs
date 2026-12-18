const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./hmo-fixture.cjs");

test("HMO membership, MFA, consent, network boundaries and limited writes", async (t) => {
  const { run, db, uid } = await fixture();
  t.after(() => db.close());
  const read = "select hmo_workspace(current_date-30,current_date+1) as result";
  const denied = async (n = 1) => assert.rejects(run(n, read), /HMO access/);
  assert.equal(
    await run(1, "select hmo_can_sign_in() as result", [], "aal1"),
    true,
  );
  await assert.rejects(run(1, read, [], "aal1"), /HMO access/);
  await assert.rejects(
    run(1, "select hmo_update_profile('User','Title')", [], "aal1"),
    /HMO access/,
  );
  await denied(3);
  await assert.rejects(
    run(1, "select * from hmo_booking_links"),
    /permission denied/,
  );
  await assert.rejects(
    run(1, "update hmo_staff set hmo_id=2"),
    /permission denied/,
  );
  await assert.rejects(
    run(1, "select hmo_workspace(current_date-93,current_date)"),
    /93 days/,
  );
  await assert.rejects(
    db.exec("begin; set local role anon; select hmo_can_sign_in(); commit;"),
    /permission denied/,
  );
  await db.exec("rollback");
  const one = await run(1, read),
    two = await run(2, read);
  assert.deepEqual(
    one.bookings.map((b) => b.member),
    ["MBR-•••1021", "MBR-•••1024"],
  );
  assert.equal(one.weeks.length, 1);
  assert.deepEqual(one.ratings, [{ provider: 1, stars: 5, count: 2 }]);
  assert.equal(one.bookings[0].status, "attended");
  assert.equal(one.providers.length, 1);
  assert.equal(two.providers.length, 2);
  assert.deepEqual(
    two.bookings.map((b) => b.member),
    ["MBR-•••1022"],
  );
  assert.doesNotMatch(
    JSON.stringify(one),
    /Other Plan|PRIVATE NOTES|patient_id|appointment_id|1022|1023|1025|"rating":/,
  );
  assert.equal(
    (
      await run(
        1,
        "select hmo_workspace(current_date,current_date,$1) as result",
        [two.bookings[0].id],
      )
    ).bookings.length,
    0,
  );
  await run(1, "select hmo_update_profile('First Officer','Manager')");
  assert.equal((await run(1, read)).account.name, "First Officer");
  assert.equal((await run(2, read)).account.name, "User 2");
  await run(1, "select hmo_contact_support('Question','Help with plan')");
  assert.deepEqual(
    (await db.query("select sender_email,subject from contact_messages")).rows,
    [{ sender_email: "1@example.invalid", subject: "[HMO 1] Question" }],
  );
  await db.query("update appointments set patient_id=$1", [uid(4)]);
  assert.equal((await run(1, read)).bookings.length, 0);
  await db.query("update appointments set patient_id=$1", [uid(3)]);
  await db.exec("delete from clinic_hmos where hmo_id=1");
  assert.equal((await run(1, read)).bookings.length, 0);
  await db.exec("update hmos set is_active=false where id=1");
  await denied();
  await db.exec(
    "update hmos set is_active=true; update profiles set status='inactive'",
  );
  await denied();
  await db.exec(
    "update profiles set status='active'; update hmo_staff set active=false",
  );
  await denied();
  await db.exec(
    "update hmo_staff set active=true; update auth.users set email_confirmed_at=null",
  );
  await denied();
});
