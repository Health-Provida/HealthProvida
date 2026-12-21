const { PGlite } = require("@electric-sql/pglite");
const { readFileSync } = require("node:fs");
const uid = (n) => "00000000-0000-0000-0000-00000000000" + n;
module.exports = async function fixture() {
  const db = new PGlite();
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal',true))$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table profiles(id uuid primary key,full_name text,status text);
 create table hmos(id bigint primary key,name text,is_active boolean);
 create table clinics(id bigint primary key,practitioner_name text,practitioner_category text,city text,state text,address text,phone text,is_active boolean);
 create table clinic_hmos(clinic_id bigint,hmo_id bigint,unique(clinic_id,hmo_id));
 create table clinic_specialties(clinic_id bigint,specialty text);
 create table appointments(id uuid primary key,clinic_id bigint,patient_id uuid,appointment_date date,appointment_time time,status text,notes text,created_at timestamptz default now(),updated_at timestamptz default now());
 create table contact_messages(sender_name text,sender_email text,sender_type text check(sender_type in ('patient','provider')),subject text,message text);
 `);
  await db.exec(
    readFileSync(
      require("node:path").join(
        __dirname,
        "../migrations/20261220_hmo_portal.sql",
      ),
      "utf8",
    ),
  );
  await db.exec(`
 insert into auth.users select ('00000000-0000-0000-0000-00000000000'||n)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
 insert into profiles select id,'User '||left(email,1),'active' from auth.users;
 insert into hmos values(1,'Meridian Test',true),(2,'Other Test',true);
 insert into clinics values (1,'Cedar Test Centre','Hospital','Wuse II','Abuja','1 Example Street','08000000000',true),
 (2,'Remote Test Clinic','Clinic','Jabi','Abuja','2 Example Street','08000000001',true);
 insert into clinic_hmos values(1,1),(1,2),(2,2);
 insert into clinic_specialties values(1,'General practice');
 insert into hmo_staff(user_id,hmo_id) values ('${uid(1)}',1),('${uid(2)}',2);
 insert into hmo_plans values(1,'PLN-1','Standard Care','Consultations'),(2,'PLN-1','Other Plan',null);
 insert into hmo_plan_providers values (1,'PLN-1',1),(2,'PLN-1',1);
 insert into appointments(id,clinic_id,patient_id,appointment_date,appointment_time,status,notes)
 select ('11111111-0000-0000-0000-00000000000'||n)::uuid,1,'${uid(3)}',
 (now() at time zone 'Africa/Lagos')::date-case when n=4 then 10 else 0 end,'12:30','completed','PRIVATE NOTES'
 from generate_series(1,5) n;
 insert into hmo_booking_links(appointment_id,patient_id,clinic_id,hmo_id,plan_code,member_suffix,consented_at,revoked_at,outcome,verified_at,wait_minutes,rating)
 select id,patient_id,clinic_id,case when right(id::text,1)='2' then 2 else 1 end,'PLN-1','102'||right(id::text,1),now()-interval '1 day',
 case when right(id::text,1)='3' then now() end,'verified',now(),16,5
 from appointments where right(id::text,1)<>'5';
 `);
  await db.exec(readFileSync(require("node:path").join(__dirname,"../migrations/20261221_patient_hmo.sql"),"utf8"));
  const run = async (n, sql, params = [], aal = "aal2") =>
    db.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query(
        "select set_config('app.uid',$1,true),set_config('app.aal',$2,true)",
        [uid(n), aal],
      );
      return (await tx.query(sql, params)).rows[0]?.result;
    });
  return { db, run, uid };
};
