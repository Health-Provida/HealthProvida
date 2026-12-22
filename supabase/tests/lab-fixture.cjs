const { PGlite } = require("@electric-sql/pglite");
const fs = require("node:fs");
module.exports = async function labFixture() {
  const db = new PGlite();
  const sql = (name) => fs.readFileSync("supabase/migrations/" + name + ".sql", "utf8");
  const run = async (s) => {
    try {
      await db.exec(s);
    } catch (e) {
      console.error(
        e.message,
        e.where,
        e.internalQuery,
        s.slice(Math.max(0, e.position - 120), Number(e.position) + 120),
      );
      throw Error(e.message);
    }
  };
  await run(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',auth.uid())$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
 create table profiles(id uuid primary key, full_name text,status text default 'active',email text,role text default 'patient',phone text);
 create function insert_profile() returns trigger language plpgsql as $$begin insert into profiles(id,email,full_name) values(new.id,new.email,new.email);return new;end$$;
 create trigger new_user after insert on auth.users for each row execute function insert_profile();
 create function has_admin_write() returns boolean language sql as $$select false$$;
 create function is_admin() returns boolean language sql as $$select false$$;
 create function update_updated_at() returns trigger language plpgsql as $$begin new.updated_at=clock_timestamp();return new;end$$;
 create table clinics(id bigint primary key,owner_id uuid);
 create table appointments(id uuid primary key,clinic_id bigint,patient_id uuid,status text);
 create table contact_messages(sender_name text,sender_email text,sender_type text,subject text,message text);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 grant usage on schema auth to authenticated;
 insert into auth.users select ('00000000-0000-0000-0000-00000000000'||s)::uuid,s||'@example.invalid',now() from generate_series(1,7) s;
 update profiles set role='super_admin' where email in ('5@example.invalid','6@example.invalid');`);
  await run(sql("supabase_lab_migration"));
  await run(
    sql("20261202_phase3_workflows").split("CREATE TRIGGER lab_order_work")[0] +
      "CREATE TRIGGER lab_order_work AFTER UPDATE OF status ON lab_orders FOR EACH ROW EXECUTE FUNCTION provision_lab_work();commit;",
  );
  await run(sql("20261222_lab_application_approval"));
  await run(`create table legacy_report_objects(result_id bigint,object_path text);
 create table clinic_lab_partners(clinic_id bigint,lab_id bigint);
 create view bookable_lab_tests as select cp.clinic_id,t.id,t.name,t.category,t.hp_price from lab_test_catalog t join clinic_lab_partners cp on cp.lab_id=t.lab_id;
 grant all on all tables in schema public to authenticated;`);
  for (const f of fs
    .readdirSync("supabase/migrations")
    .filter((f) => /^2026(122[789]|123[01])_lab_/.test(f))
    .sort()) {
    await run(
      sql(f.slice(0, -4))
        .split("select cron.schedule")[0]
        .replace(/do \$keys\$[\s\S]*?end \$keys\$;/, "") +
        (sql(f.slice(0, -4)).includes("select cron.schedule") ? "commit;" : ""),
    );
  }
  await run("insert into lab_private.sessions select id,id,now() from profiles");
  return db;
};
if (require.main === module)
  module
    .exports()
    .then((db) => db.close())
    .then(() => console.log("Lab migrations applied"));
