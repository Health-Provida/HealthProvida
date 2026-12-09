-- Run against a disposable migrated Supabase database. All fixtures roll back.
begin;
insert into auth.users(id,email) values
  ('70000000-0000-4000-8000-000000000001','reviewer@example.invalid'),
  ('70000000-0000-4000-8000-000000000002','applicant@example.invalid');
update profiles set role='admin' where id='70000000-0000-4000-8000-000000000001';

do $$
declare
  reviewer uuid := '70000000-0000-4000-8000-000000000001';
  applicant uuid := '70000000-0000-4000-8000-000000000002';
  app uuid;
  previous_photo text := 'https://example.invalid/storage/v1/object/public/provider-uploads/applications/old.jpg';
  document_path text := applicant || '/replacement.pdf';
  photo_path text := 'applications/' || applicant || '/replacement.jpeg';
  ticket uuid;
  photo_ticket uuid;
  result provider_applications%rowtype;
begin
  insert into provider_applications(applicant_id,practitioner_name,practitioner_type,email,phone,address,facility_image_url)
  values(applicant,'Review fixture','Clinic','applicant@example.invalid','000','Test address',previous_photo) returning id into app;
  insert into storage.objects(bucket_id,name,owner_id) values
    ('registration-documents',document_path,applicant::text),('provider-uploads',photo_path,applicant::text);
  perform set_config('request.jwt.claim.sub',reviewer::text,true);
  perform flag_application_file(app,'registration',null,'Upload a legible copy');
  perform flag_application_file(app,'photo-1',previous_photo,'Use a brighter photo');
  select (requested_changes->'registration'->>'id')::uuid,(requested_changes->'photo-1'->>'id')::uuid
    into ticket,photo_ticket from provider_applications where id=app;
  begin
    update provider_applications set status='approved' where id=app;
    raise exception 'Approved with open corrections';
  exception when check_violation then null; end;
  begin
    perform replace_application_file(app,'registration',ticket,document_path);
    raise exception 'Another account replaced a document';
  exception when no_data_found then null; end;
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  perform replace_application_file(app,'registration',ticket,document_path);
  select * into strict result from provider_applications where id=app;
  if result.registration_document is distinct from document_path or result.facility_image_url is distinct from previous_photo
    or result.requested_changes ? 'registration' or not result.requested_changes ? 'photo-1'
    then raise exception 'Document replacement changed other files or requests'; end if;
  begin
    perform replace_application_file(app,'registration',ticket,document_path);
    raise exception 'Consumed request accepted';
  exception when raise_exception then
    if sqlerrm <> 'This correction is no longer open' then raise; end if;
  end;
  perform replace_application_file(app,'photo-1',photo_ticket,photo_path);
  select * into strict result from provider_applications where id=app;
  if result.requested_changes <> '{}'::jsonb or result.status <> 'pending'
    or result.registration_document is distinct from document_path or result.address <> 'Test address'
    or result.facility_image_urls[1] is distinct from result.facility_image_url
    or result.facility_image_url not like '%' || photo_path then raise exception 'Legacy photo replacement failed'; end if;
  -- Re-reviewing the same slot creates a fresh request. An old browser tab
  -- cannot consume it, even if it belongs to the applicant.
  perform set_config('request.jwt.claim.sub',reviewer::text,true);
  perform flag_application_file(app,'registration',document_path,'Please include the last page');
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  begin
    perform replace_application_file(app,'registration',ticket,document_path);
    raise exception 'Stale ticket consumed a newer request';
  exception when raise_exception then
    if sqlerrm <> 'This correction is no longer open' then raise; end if;
  end;
  if not exists(select from provider_applications where id=app and requested_changes ? 'registration')
    then raise exception 'Fresh request lost'; end if;
end $$;
rollback;
