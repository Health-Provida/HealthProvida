const fs = require("fs");
const imagingFixture = require("./imaging-fixture.cjs");
(async () => {
  const db = await imagingFixture();
  await db.exec(fs.readFileSync("supabase/tests/imaging_center.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/tests/patient_imaging.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/tests/imaging_requests.sql", "utf8"));
  console.log("Integration OK");
  await db.close();
})().catch((e) => {
  console.error(
    e.message,
    e.where,
    e.detail,
    e.position,
    e.query?.slice(Math.max(0, +e.position - 200), +e.position + 200),
  );
  process.exitCode = 1;
});
