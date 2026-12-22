const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
module.exports = async function imagingFixture() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',coalesce(nullif(current_setting('app.sid',true),''),current_setting('app.uid',true)))$$;
 create table provider_applications(id uuid primary key,status text,operating_hours jsonb);
 create function public.has_admin_write() returns boolean language sql stable as $$select false$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table profiles(id uuid primary key, full_name text,status text,email text);
 create table contact_messages(sender_name text,sender_email text,sender_type text,subject text,message text); create table clinics(id bigint primary key,owner_id uuid,is_active boolean, practitioner_name text default 'Horizon Imaging', address text default 'Ikeja, Lagos',phone text,email text,description text);
 create table reviews(id bigint primary key,clinic_id bigint);
 create table storage.objects(bucket_id text,name text,owner_id text);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to authenticated;
 grant select,insert on storage.objects to authenticated; grant select on reviews to authenticated;`);
  await db.exec(fs.readFileSync("supabase/migrations/20261218_imaging_center.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261219_patient_imaging.sql", "utf8"));
  await db.exec(`insert into auth.users select ('00000000-0000-0000-0000-00000000000'||s)::uuid,s||'@example.invalid',now() from generate_series(1,4) s;
 insert into profiles select id,email,'active',email from auth.users;
 insert into clinics select row_number() over(order by email),id,true from auth.users;
 insert into imaging_centers(clinic_id,hours) select id,(select jsonb_object_agg(x,jsonb_build_object('open','00:00','close','23:59')) from generate_series(1,7) x) from clinics where id<=2;`);
  await db.exec(fs.readFileSync("supabase/migrations/20261223_imaging_workflows.sql", "utf8"));
  await db.exec(`insert into imaging_private.sessions(actor,session_id) select id,id from profiles;
   update imaging_centers set lifecycle='Verified',verified_at=now(),expires_at=now()+interval '1 year'`);
  // Cron and pg_net run only on Supabase. Test the same enqueue and refund routines here.
  await db.exec(
    fs
      .readFileSync("supabase/migrations/20261224_imaging_delivery.sql", "utf8")
      .split("select cron.schedule")[0]
      .replace(/do \$keys\$[\s\S]*?end \$keys\$;/, "") + "commit;",
  );
  await db.exec(fs.readFileSync("supabase/migrations/20261225_imaging_continuity.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261226_imaging_requests.sql", "utf8"));
  return db;
};
