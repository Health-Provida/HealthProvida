-- Run with the database owner on a project with an active super admin.
-- No emails are sent. All fixtures and decisions are rolled back.
begin;
do $test$
declare
  applicant uuid := gen_random_uuid();
  reviewer uuid;
  approved_id bigint;
  rejected_id bigint;
  org bigint;
  reg text := 'QA-' || applicant;
begin
  select id into strict reviewer from public.profiles
    where role='super_admin' and status='active' limit 1;
  insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
    values(applicant,applicant || '@example.invalid','{"first_name":"QA","last_name":"Applicant"}',now());
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  set local role authenticated;
  insert into public.lab_applications(lab_name,registration_number,contact_person_name,email,phone,branches,test_catalog)
  values('QA lab',reg,'QA applicant','qa@example.invalid','08000000000',
    '[{"name":"Main","address":"1 Example","operating_hours":[{"day":"Monday","isOpen":true,"openTime":"08:00","closeTime":"18:00"}]},{"name":"Second","address":"2 Example","operating_hours":[]}]',
    '{"selected_categories":["Haematology"],"custom_tests":[],"selected_tests":[]}')
  returning id into approved_id;
  insert into public.lab_applications(lab_name,registration_number,contact_person_name,email,phone,branches,test_catalog)
    select lab_name,reg||'-reject',contact_person_name,email,phone,branches,test_catalog
    from public.lab_applications where id=approved_id returning id into rejected_id;
  update public.lab_applications set status='approved' where id=approved_id;
  if found then raise exception 'Applicant could approve'; end if;
  if exists(select from public.lab_staff where user_id=applicant) then raise exception 'Premature staff access'; end if;
  perform set_config('request.jwt.claim.sub',reviewer::text,true);
  update public.lab_applications set status='rejected' where id=rejected_id and status='pending';
  if not found or exists(select from public.lab_organizations where owner_id=applicant) then
    raise exception 'Rejection failed'; end if;
  update public.lab_applications set status='approved' where id=approved_id and status='pending'
    returning lab_id into strict org;
  update public.lab_applications set status='approved' where id=approved_id and status='pending';
  if found then raise exception 'Duplicate approval'; end if;
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  if not exists(select from public.lab_applications where id=approved_id and reviewed_by=reviewer and reviewed_at is not null and lab_id=org)
    or (select count(*) from public.lab_staff s join public.lab_organizations l on l.id=s.lab_id
      where s.user_id=applicant and s.lab_id=org and s.role='lab_admin' and s.is_active
        and l.is_active and l.is_verified and l.owner_id=applicant) <> 1
    or (select count(*) from public.lab_branches where lab_id=org) <> 2
    or not exists(select from public.lab_operating_hours where lab_id=org and day='Monday' and open_time='08:00')
    then raise exception 'Provisioning or staff read failed'; end if;
  reset role;
end;
$test$;
rollback;
