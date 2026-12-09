-- Private registration evidence stays separate from publishable facility photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('registration-documents','registration-documents', false, 5242880,
        array['application/pdf','image/jpeg','image/png']);

create policy registration_upload on storage.objects for insert to authenticated
with check (bucket_id = 'registration-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy registration_view on storage.objects for select to authenticated
using (bucket_id = 'registration-documents' and
       ((storage.foldername(name))[1] = auth.uid()::text or public.has_admin_write()));

alter table public.provider_applications
  add column registration_number text,
  add column registration_document text,
  add column requested_changes jsonb not null default '{}',
  add constraint registration_document_owner check
    (registration_document is null or split_part(registration_document,'/',1) = applicant_id::text);

alter policy provider_apps_insert on public.provider_applications
  with check (auth.uid() = applicant_id and status = 'pending' and requested_changes = '{}'::jsonb);

-- All approval entry points must observe outstanding corrections.
alter table public.provider_applications add constraint approval_requires_corrections
  check (status <> 'approved' or requested_changes = '{}'::jsonb);

create function public.flag_application_file(app_id uuid, slot text, expected_file text, reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a provider_applications%rowtype;
  current_file text;
  correction_id uuid := gen_random_uuid();
begin
  if auth.uid() is null or has_admin_write() is not true then raise exception 'Reviewer access required'; end if;
  select * into strict a from provider_applications where id = app_id for update;
  if a.status <> 'pending' or a.applicant_id is null or a.requested_changes ? slot
    then raise exception 'Refresh the application before requesting changes'; end if;
  if slot = 'registration' then
    current_file := a.registration_document;
  elsif slot ~ '^photo-[1-9][0-9]*$' then
    current_file := (a.facility_image_urls)[split_part(slot,'-',2)::int];
    if slot = 'photo-1' then current_file := coalesce(current_file,a.facility_image_url); end if;
    if current_file is null then raise exception 'Photo missing'; end if;
  else raise exception 'Unknown file'; end if;
  if current_file is distinct from expected_file or coalesce(length(trim(reason)),0) not between 1 and 1000
    then raise exception 'Refresh the file and enter a reason'; end if;
  update provider_applications set requested_changes = requested_changes ||
    jsonb_build_object(slot,jsonb_build_object('id',correction_id,'reason',trim(reason))), updated_at = now()
    where id = app_id;
  perform queue_notice('application/correction/' || correction_id, a.email, null,
    'Changes needed for your provider application',
    'Sign in to HealthProvida and open Provider application to review the requested update.');
end $$;

create function public.replace_application_file(app_id uuid, slot text, request_id uuid, object_name text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a provider_applications%rowtype;
  bucket text;
  idx integer;
  old_url text;
  new_url text;
begin
  select * into strict a from provider_applications where id = app_id and applicant_id = auth.uid() for update;
  if a.status <> 'pending' or request_id is null or (a.requested_changes->slot->>'id') is distinct from request_id::text
    then raise exception 'This correction is no longer open'; end if;
  bucket := case when slot = 'registration' then 'registration-documents' else 'provider-uploads' end;
  if (slot = 'registration' and split_part(object_name,'/',1) is distinct from auth.uid()::text) or
     (slot <> 'registration' and object_name not like 'applications/' || auth.uid()::text || '/%') or
     not exists(select 1 from storage.objects where bucket_id = bucket and name = object_name and owner_id = auth.uid()::text)
    then raise exception 'Upload missing'; end if;
  if slot = 'registration' then
    if object_name = a.registration_document then raise exception 'Choose a replacement file'; end if;
    a.registration_document := object_name;
  else
    idx := split_part(slot,'-',2)::int;
    old_url := coalesce((a.facility_image_urls)[idx],a.facility_image_url);
    if position('/storage/v1/object/public/provider-uploads/' in old_url) = 0 then raise exception 'Unrecognized photo location'; end if;
    new_url := split_part(old_url,'/storage/v1/object/public/provider-uploads/',1)
      || '/storage/v1/object/public/provider-uploads/' || object_name;
    if new_url = old_url then raise exception 'Choose a replacement file'; end if;
    a.facility_image_urls[idx] := new_url;
    if idx = 1 then a.facility_image_url := new_url; end if;
  end if;
  update provider_applications set registration_document = a.registration_document,
    facility_image_url = a.facility_image_url, facility_image_urls = a.facility_image_urls,
    requested_changes = requested_changes - slot, updated_at = now() where id = app_id;
end $$;

revoke all on function public.flag_application_file(uuid,text,text,text), public.replace_application_file(uuid,text,uuid,text) from public;
grant execute on function public.flag_application_file(uuid,text,text,text), public.replace_application_file(uuid,text,uuid,text) to authenticated;
