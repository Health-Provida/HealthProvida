-- Run against a disposable Supabase database after the Phase 3 migrations.
BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-4000-8000-000000000001','scientist@example.invalid'),
 ('00000000-0000-4000-8000-000000000002','patient@example.invalid'),
 ('00000000-0000-4000-8000-000000000003','other@example.invalid');
INSERT INTO lab_organizations(owner_id,name,slug) VALUES
 ('00000000-0000-4000-8000-000000000001','Test Laboratory','phase-three-test');
INSERT INTO lab_staff(lab_id,user_id,role) SELECT id,owner_id,'lab_scientist' FROM lab_organizations WHERE slug='phase-three-test';
INSERT INTO lab_test_catalog(lab_id,name,category,lab_price,hp_price)
 SELECT id,'Test panel','Other',20,25 FROM lab_organizations WHERE slug='phase-three-test';
INSERT INTO lab_orders(lab_id,order_number,patient_id,created_by)
 SELECT id,'phase-three-order','00000000-0000-4000-8000-000000000002',owner_id FROM lab_organizations WHERE slug='phase-three-test';
INSERT INTO lab_order_tests(order_id,test_id,test_name,price)
 SELECT o.id,t.id,t.name,t.hp_price FROM lab_orders o JOIN lab_test_catalog t ON t.lab_id=o.lab_id WHERE o.order_number='phase-three-order';

UPDATE profiles SET role='super_admin' WHERE id='00000000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
DO $$
DECLARE h bigint; c bigint;
BEGIN
 PERFORM save_hmo_account(NULL,'{"name":"Phase 3 test HMO","status":"Active","contact":"admin only"}');
 SELECT id INTO STRICT h FROM hmos WHERE name='Phase 3 test HMO';
 PERFORM save_hmo_account(h,'{"status":"Inactive"}');
 IF EXISTS(SELECT FROM hmos WHERE id=h AND is_active) THEN RAISE EXCEPTION 'HMO deactivation failed'; END IF;
 INSERT INTO clinics(practitioner_name,practice_type,address,phone) VALUES('Phase 3 test clinic','Clinic','Test','000') RETURNING id INTO c;
 UPDATE clinics SET verification='verified',is_verified=true WHERE id=c;
 IF NOT EXISTS(SELECT FROM admin_providers_view WHERE id=c::text AND verification='Verified') OR
    NOT EXISTS(SELECT FROM admin_audit_log WHERE entity_id=c::text AND entity='Provider') THEN RAISE EXCEPTION 'Clinic governance failed'; END IF;
 PERFORM manage_profile_access('00000000-0000-4000-8000-000000000002','patient');
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
UPDATE lab_orders SET status='awaiting_sample' WHERE order_number='phase-three-order';
UPDATE lab_orders SET status='processing' WHERE order_number='phase-three-order';
UPDATE lab_orders SET status='results_ready' WHERE order_number='phase-three-order';
DO $$
DECLARE r lab_results; path text; analytes jsonb := '[{"analyte":"Example","value":"5","range":"4-8","flag":"Normal"}]';
BEGIN
 SELECT lr.* INTO STRICT r FROM lab_results lr JOIN lab_orders o ON lr.order_id=o.id WHERE o.order_number='phase-three-order';
 BEGIN
   PERFORM save_lab_report(r.id,'Incomplete','',analytes,concat(r.lab_id,'/',r.id,'/missing.pdf'));
   RAISE EXCEPTION 'Publication without a file succeeded';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Report file is missing' THEN RAISE; END IF;
 END;
 PERFORM save_lab_report(r.id,'Draft','',analytes,NULL);
 path := concat(r.lab_id,'/',r.id,'/test.pdf');
 INSERT INTO storage.objects(bucket_id,name) VALUES ('lab-results',path);
 PERFORM save_lab_report(r.id,'Final','',analytes,path);
 IF NOT EXISTS (SELECT FROM lab_results WHERE id=r.id AND status='published' AND report_url=path)
   THEN RAISE EXCEPTION 'Publication failed'; END IF;
END $$;
UPDATE lab_orders SET status='completed' WHERE order_number='phase-three-order';
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM lab_results WHERE reporting_lab='Test Laboratory' AND sample_reference IS NOT NULL)
   THEN RAISE EXCEPTION 'Patient report references missing'; END IF;
 IF NOT EXISTS (SELECT FROM storage.objects WHERE bucket_id='lab-results' AND name LIKE '%/test.pdf')
   THEN RAISE EXCEPTION 'Patient cannot download own report'; END IF;
END $$;
RESET ROLE;
UPDATE profiles SET role='patient' WHERE id='00000000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN
 IF EXISTS (SELECT FROM admin_hmo_accounts WHERE contact='admin only') THEN RAISE EXCEPTION 'Private HMO terms exposed'; END IF;
 IF EXISTS (SELECT FROM storage.objects WHERE bucket_id='lab-results' AND name LIKE '%/test.pdf')
   THEN RAISE EXCEPTION 'Unrelated account can read report'; END IF;
END $$;
ROLLBACK;
