const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
(async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid',true)::uuid$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table profiles(id uuid primary key, full_name text,status text,email text);
 create table contact_messages(sender_name text,sender_email text,sender_type text,subject text,message text); create table clinics(id bigint primary key,owner_id uuid,is_active boolean);
 create table reviews(id bigint primary key,clinic_id bigint);
 create table storage.objects(bucket_id text,name text,owner_id text);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to authenticated;
 grant select,insert on storage.objects to authenticated; grant select on reviews to authenticated;`);
  await db.exec(
    fs.readFileSync("supabase/migrations/20261218_imaging_center.sql", "utf8"),
  );
  console.log("Migration OK");
  await db.exec(`insert into auth.users select ('00000000-0000-0000-0000-00000000000'||s)::uuid,s||'@example.invalid',now() from generate_series(1,4) s;
 insert into profiles select id,email,'active',email from auth.users;
 insert into clinics select row_number() over(order by email),id,true from auth.users;
 insert into imaging_centers(clinic_id,hours) select id,(select jsonb_object_agg(x,jsonb_build_object('open','00:00','close','23:59')) from generate_series(1,7) x) from clinics where id<=2;`);
  await db.exec(fs.readFileSync("supabase/tests/imaging_center.sql", "utf8"));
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
