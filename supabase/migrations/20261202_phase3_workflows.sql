-- Apply after the base, provider dashboard, lab, admin and storage migrations.
BEGIN;
CREATE TABLE IF NOT EXISTS lab_applications (
  id bigint generated always as identity primary key,
  applicant_id uuid not null default auth.uid() references profiles(id),
  lab_name text not null, registration_number text not null, lab_type text,
  contact_person_name text not null, email text not null, phone text not null, website text,
  branches jsonb not null, test_catalog jsonb not null, home_collection boolean,
  turnaround_time_hours integer, status text not null default 'pending',
  created_at timestamptz not null default now()
);
ALTER TABLE lab_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY application_submit ON lab_applications FOR INSERT TO authenticated
  WITH CHECK (applicant_id = auth.uid() AND status = 'pending');
CREATE POLICY application_read ON lab_applications FOR SELECT TO authenticated
  USING (applicant_id = auth.uid() OR has_admin_write());
CREATE POLICY application_review ON lab_applications FOR UPDATE TO authenticated USING (has_admin_write());

ALTER TABLE lab_results ADD COLUMN IF NOT EXISTS report_url text,
 ADD COLUMN IF NOT EXISTS reporting_lab text, ADD COLUMN IF NOT EXISTS sample_reference text;
UPDATE lab_results r SET reporting_lab=l.name,sample_reference=s.sample_number
 FROM lab_organizations l,lab_samples s WHERE r.lab_id=l.id AND r.sample_id=s.id AND r.status='published';
CREATE OR REPLACE FUNCTION save_lab_report(result_key bigint, report_summary text, interpretation text, analytes jsonb, report_path text, expected_version timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r lab_results;
BEGIN
  SELECT * INTO STRICT r FROM lab_results WHERE id = result_key FOR UPDATE;
  IF NOT is_staff_of_lab(r.lab_id) OR r.status = 'published' THEN RAISE EXCEPTION 'Report is read-only'; END IF;
  IF expected_version IS NOT NULL AND expected_version <> r.updated_at THEN RAISE EXCEPTION 'The report changed. Reload before saving'; END IF;
  IF report_path IS NOT NULL THEN
    IF NOT EXISTS (SELECT FROM storage.objects WHERE bucket_id='lab-results' AND name=report_path) THEN RAISE EXCEPTION 'Report file is missing'; END IF;
    IF NOT can_publish_results(r.lab_id) OR split_part(report_path,'/',1) <> r.lab_id::text
       OR split_part(report_path,'/',2) <> r.id::text THEN RAISE EXCEPTION 'Invalid report publication'; END IF;
    IF jsonb_array_length(analytes) = 0 OR EXISTS (SELECT FROM jsonb_array_elements(analytes) a
      WHERE coalesce(trim(a->>'analyte'),'') = '' OR coalesce(trim(a->>'value'),'') = '')
      THEN RAISE EXCEPTION 'Complete each analyte and value before publishing'; END IF;
  END IF;
  DELETE FROM lab_result_rows WHERE result_id = r.id;
  INSERT INTO lab_result_rows(result_id,analyte,value,ref_range,flag,sort_order)
    SELECT r.id, a->>'analyte', a->>'value', a->>'range', a->>'flag', n
    FROM jsonb_array_elements(analytes) WITH ORDINALITY AS item(a,n);
  UPDATE lab_results SET reporting_lab=(SELECT name FROM lab_organizations WHERE id=r.lab_id),
    sample_reference=(SELECT sample_number FROM lab_samples WHERE id=r.sample_id), summary = report_summary, comment = interpretation, report_url = report_path,
    status = CASE WHEN report_path IS NULL THEN 'review' ELSE 'published' END,
    published_at = CASE WHEN report_path IS NOT NULL THEN now() END,
    published_by = CASE WHEN report_path IS NOT NULL THEN auth.uid() END WHERE id = r.id;
END $$;

-- Order transitions provision missing samples and per-test drafts atomically.
CREATE OR REPLACE FUNCTION provision_lab_work() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE item record; sample_key bigint;
BEGIN
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;
  IF NEW.status = 'completed' AND (NOT EXISTS (SELECT FROM lab_results WHERE order_id = NEW.id)
    OR EXISTS (SELECT FROM lab_results WHERE order_id = NEW.id AND status <> 'published'))
    THEN RAISE EXCEPTION 'Publish all reports before delivery'; END IF;
  IF NEW.status NOT IN ('awaiting_sample','processing','results_ready') THEN RETURN NEW; END IF;
  FOR item IN SELECT DISTINCT test_name FROM lab_order_tests WHERE order_id = NEW.id LOOP
    SELECT id INTO sample_key FROM lab_samples WHERE order_id = NEW.id AND test_name = item.test_name ORDER BY id LIMIT 1;
    IF sample_key IS NULL THEN
      INSERT INTO lab_samples(lab_id,order_id,sample_number,patient_id,test_name,collection_type)
      VALUES (NEW.lab_id,NEW.id,generate_lab_sample_number(),NEW.patient_id,item.test_name,NEW.collection_type)
      RETURNING id INTO sample_key;
    END IF;
    IF NEW.status IN ('processing','results_ready') THEN
      UPDATE lab_samples SET status='collected',collected_at=now(),collected_by=auth.uid()
      WHERE id=sample_key AND status='awaiting';
    END IF;
    IF NEW.status='results_ready' AND NOT EXISTS (SELECT FROM lab_results WHERE order_id=NEW.id AND sample_id=sample_key AND test_name=item.test_name) THEN
      INSERT INTO lab_results(lab_id,order_id,sample_id,patient_id,test_name)
      VALUES (NEW.lab_id,NEW.id,sample_key,NEW.patient_id,item.test_name);
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER lab_order_work AFTER UPDATE OF status ON lab_orders FOR EACH ROW EXECUTE FUNCTION provision_lab_work();

ALTER TABLE clinic_images ADD COLUMN IF NOT EXISTS image_review_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS admin_notes text, ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS admin_note text, ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER POLICY reviews_select ON reviews USING (status = 'approved' OR patient_id = auth.uid());
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS admin_reply text, ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
UPDATE contact_messages SET status='read' WHERE is_read AND status='new';

-- Keep commercial terms private while using the public HMO directory as the canonical identity.
ALTER TABLE admin_hmo_accounts ADD COLUMN IF NOT EXISTS hmo_id bigint UNIQUE REFERENCES hmos(id) ON DELETE CASCADE;
INSERT INTO hmos(name) SELECT DISTINCT name FROM admin_hmo_accounts ON CONFLICT(name) DO NOTHING;
UPDATE admin_hmo_accounts account SET hmo_id=h.id FROM hmos h
 WHERE account.name=h.name AND account.hmo_id IS NULL
 AND (SELECT count(*) FROM admin_hmo_accounts a WHERE a.name=h.name)=1;

CREATE OR REPLACE FUNCTION save_hmo_account(hmo_key bigint, fields jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE account admin_hmo_accounts;
BEGIN
 IF NOT has_admin_write() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF hmo_key IS NULL THEN
   INSERT INTO hmos(name,is_active) VALUES(fields->>'name',fields->>'status'<>'Inactive') RETURNING id INTO hmo_key;
 ELSE
   UPDATE hmos SET name=coalesce(fields->>'name',name),is_active=coalesce(fields->>'status'<>'Inactive',is_active) WHERE id=hmo_key;
   IF NOT FOUND THEN RAISE EXCEPTION 'HMO not found'; END IF;
 END IF;
 SELECT * INTO account FROM admin_hmo_accounts WHERE hmo_id=hmo_key;
 INSERT INTO admin_hmo_accounts(hmo_id,name,members,plan,status,monthly_revenue,renewal_date,contact,authorization_latency_mins)
 SELECT id,name,coalesce((fields->>'members')::int,account.members,0),coalesce(fields->>'plan',account.plan,'FREE'),
 coalesce(fields->>'status',account.status,'Active'),coalesce((fields->>'monthlyRevenue')::int,account.monthly_revenue,0),
 coalesce(nullif(fields->>'renewalDate','')::date,account.renewal_date,current_date),
 coalesce(fields->>'contact',account.contact,''),coalesce((fields->>'authorizationLatencyMins')::int,account.authorization_latency_mins,0)
 FROM hmos WHERE id=hmo_key ON CONFLICT(hmo_id) DO UPDATE SET
 name=excluded.name,members=excluded.members,plan=excluded.plan,status=excluded.status,monthly_revenue=excluded.monthly_revenue,
 renewal_date=excluded.renewal_date,contact=excluded.contact,authorization_latency_mins=excluded.authorization_latency_mins;
END $$;
CREATE POLICY hmo_terms_manage ON admin_hmo_accounts FOR ALL TO authenticated USING(has_admin_write()) WITH CHECK(has_admin_write());
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
-- Only the privileged account-management path can change roles and account state.
CREATE OR REPLACE FUNCTION protect_profile_access() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('anon','authenticated') AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status)
  THEN RAISE EXCEPTION 'Use account management to change access'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_profile_access BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION protect_profile_access();
DROP POLICY IF EXISTS profiles_admin_update ON profiles;
ALTER POLICY profiles_insert ON profiles WITH CHECK (auth.uid() = id AND role = 'patient' AND status = 'active');
CREATE POLICY profiles_admin_update ON profiles FOR UPDATE USING (has_admin_write());
CREATE OR REPLACE FUNCTION manage_profile_access(target_user uuid,new_role text DEFAULT NULL,deactivate boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor text; target text;
BEGIN
  SELECT role INTO actor FROM profiles WHERE id=auth.uid() AND status='active';
  SELECT role INTO STRICT target FROM profiles WHERE id=target_user FOR UPDATE;
  IF actor IS NULL OR actor NOT IN ('admin','super_admin') OR target_user=auth.uid()
    OR (actor='admin' AND (target IN ('admin','super_admin','moderator') OR coalesce(new_role,'') IN ('admin','super_admin','moderator')))
    THEN RAISE EXCEPTION 'Account change not permitted'; END IF;
  UPDATE profiles SET role=coalesce(new_role,role),status=CASE WHEN deactivate THEN 'inactive' ELSE status END WHERE id=target_user;
  IF deactivate THEN
    UPDATE auth.users SET banned_until=now()+interval '100 years' WHERE id=target_user;
    DELETE FROM auth.sessions WHERE user_id=target_user;
    UPDATE lab_staff SET is_active=false WHERE user_id=target_user;
  END IF;
END $$;
REVOKE ALL ON FUNCTION manage_profile_access(uuid,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION manage_profile_access(uuid,text,boolean) TO authenticated;

-- Restrict legacy authenticated-wide governance policies even when additional policies exist.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['admin_providers','admin_tariffs','admin_encounters','admin_hmo_accounts','admin_transactions','admin_campaigns','admin_users','admin_audit_log','admin_dashboard_stats'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('CREATE POLICY governance_access ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (has_admin_write()) WITH CHECK (has_admin_write())',t);
    END IF;
  END LOOP;
END $$;

ALTER POLICY lab_results_update ON lab_results USING (is_staff_of_lab(lab_id) AND status <> 'published')
 WITH CHECK (is_staff_of_lab(lab_id) AND (status <> 'published' OR can_publish_results(lab_id)));
ALTER POLICY lab_results_insert ON lab_results WITH CHECK (is_staff_of_lab(lab_id) AND status <> 'published'
 AND EXISTS (SELECT FROM lab_orders o JOIN lab_samples s ON s.order_id=o.id WHERE o.id=lab_results.order_id
 AND o.lab_id=lab_results.lab_id AND o.patient_id=lab_results.patient_id AND s.id=lab_results.sample_id AND s.lab_id=o.lab_id));
ALTER POLICY lab_result_rows_insert ON lab_result_rows WITH CHECK (EXISTS (SELECT FROM lab_results r
 WHERE r.id=result_id AND is_staff_of_lab(r.lab_id) AND r.status <> 'published'));
ALTER POLICY lab_result_rows_update ON lab_result_rows USING (EXISTS (SELECT FROM lab_results r
 WHERE r.id=result_id AND is_staff_of_lab(r.lab_id) AND r.status <> 'published'));
CREATE OR REPLACE FUNCTION has_admin_write() RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
 SELECT EXISTS (SELECT FROM profiles WHERE id=auth.uid() AND status='active' AND role IN ('admin','super_admin'))
$$;
-- Keep identities bound to the order that created the report.
CREATE OR REPLACE FUNCTION guard_report_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.lab_id,NEW.patient_id,NEW.order_id,NEW.sample_id) IS DISTINCT FROM
    (OLD.lab_id,OLD.patient_id,OLD.order_id,OLD.sample_id) THEN
   RAISE EXCEPTION 'Report identity cannot be changed';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER report_identity BEFORE UPDATE ON lab_results FOR EACH ROW EXECUTE FUNCTION guard_report_identity();

CREATE OR REPLACE VIEW governance_dashboard WITH (security_invoker=true) AS
SELECT 1 AS id,
 (SELECT count(*) FROM clinics) AS total_providers,
 (SELECT count(*) FROM clinics WHERE is_active) AS active_providers,
 (SELECT count(*) FROM admin_providers_view WHERE verification IN ('Submitted','Under Review','Changes Required')) AS pending_verification,
 (SELECT count(*) FROM appointments WHERE appointment_date=current_date AND status <> 'cancelled') AS total_bookings_today,
 (SELECT count(*) FROM admin_encounters WHERE check_in_time::date=current_date) AS total_encounters_today,
 (SELECT coalesce(sum(platform_revenue),0) FROM admin_transactions WHERE status='Settled' AND date >= date_trunc('month',now())) AS platform_revenue_mtd,
 (SELECT coalesce(round(avg(authorization_latency_mins),1),0) FROM admin_hmo_accounts WHERE authorization_latency_mins>0) AS avg_hmo_latency_mins,
 now() AS updated_at WHERE has_admin_write();

CREATE OR REPLACE FUNCTION log_clinic_governance() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF has_admin_write() AND (NEW.verification,NEW.verification_note,NEW.under_review,NEW.visibility,NEW.is_active,NEW.governance_status)
  IS DISTINCT FROM (OLD.verification,OLD.verification_note,OLD.under_review,OLD.visibility,OLD.is_active,OLD.governance_status) THEN
  INSERT INTO admin_audit_log(admin,action,entity,entity_id,previous_status,new_status,details)
  SELECT coalesce(nullif(full_name,''),email),'Updated facility','Provider',NEW.id::text,OLD.verification::text,
    NEW.verification::text,coalesce(NEW.verification_note,'') FROM profiles WHERE id=auth.uid();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER clinic_governance_log AFTER UPDATE ON clinics FOR EACH ROW EXECUTE FUNCTION log_clinic_governance();
-- Owners can edit their submissions. Only reviewers can change a moderation decision.
CREATE OR REPLACE FUNCTION protect_moderation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('anon','authenticated') AND NOT is_admin() THEN
   IF TG_TABLE_NAME='reviews' THEN
     IF TG_OP='INSERT' THEN NEW.status:='approved'; NEW.admin_note:=NULL;
     ELSE NEW.status:=OLD.status; NEW.admin_note:=OLD.admin_note; END IF;
   ELSE
     IF TG_OP='INSERT' OR NEW.image_url IS DISTINCT FROM OLD.image_url THEN
       NEW.image_review_status:='pending'; NEW.admin_notes:=NULL; NEW.reviewed_at:=NULL;
     ELSE NEW.image_review_status:=OLD.image_review_status; NEW.admin_notes:=OLD.admin_notes; NEW.reviewed_at:=OLD.reviewed_at; END IF;
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER review_moderation_fields BEFORE INSERT OR UPDATE ON reviews FOR EACH ROW EXECUTE FUNCTION protect_moderation();
CREATE TRIGGER photo_moderation_fields BEFORE INSERT OR UPDATE ON clinic_images FOR EACH ROW EXECUTE FUNCTION protect_moderation();
-- Renaming gallery_images preserves the old policy name on some installations.
DROP POLICY IF EXISTS gallery_images_select ON public.clinic_images;
DROP POLICY IF EXISTS clinic_images_select ON public.clinic_images;
CREATE POLICY clinic_images_select ON public.clinic_images FOR SELECT
  USING (image_review_status NOT IN ('rejected','reshoot_requested'));
COMMIT;
