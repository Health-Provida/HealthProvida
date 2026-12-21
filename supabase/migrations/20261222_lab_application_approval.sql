begin;
set local lock_timeout = '5s';

alter table public.lab_applications
  add column lab_id bigint unique references public.lab_organizations(id),
  add column reviewed_by uuid references public.profiles(id),
  add column reviewed_at timestamptz;

-- A decision is final. Two reviewers cannot create two labs for one registration.
create unique index lab_approved_registration
  on public.lab_applications (lower(btrim(registration_number))) where status = 'approved';
create unique index lab_pending_registration
  on public.lab_applications (applicant_id, lower(btrim(registration_number))) where status = 'pending';

alter policy application_submit on public.lab_applications with check (
  applicant_id = auth.uid() and status = 'pending' and lab_id is null
  and reviewed_by is null and reviewed_at is null
  and btrim(lab_name) <> '' and btrim(registration_number) <> ''
  and jsonb_typeof(branches) = 'array' and jsonb_array_length(branches) > 0
);

-- The existing admin portal updates only status. Never allow replacing the applicant.
revoke update on public.lab_applications from public, anon, authenticated;
grant update(status) on public.lab_applications to authenticated;

create function public.provision_approved_lab()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  branch jsonb;
  hour_row jsonb;
  main_branch boolean := true;
begin
  if not exists (select 1 from public.profiles
      where id = auth.uid() and status = 'active' and role = 'super_admin') then
    raise exception 'An active super admin must review laboratory applications' using errcode='42501';
  end if;
  if old.status <> 'pending' or new.status not in ('approved','rejected')
     or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Only a pending application can be reviewed';
  end if;
  new.reviewed_by := auth.uid();
  new.reviewed_at := now();
  if new.status = 'rejected' then return new; end if;

  if old.applicant_id = auth.uid() or not exists (
    select 1 from public.profiles where id = old.applicant_id and status = 'active'
  ) then raise exception 'A different active applicant is required'; end if;

  insert into public.lab_organizations
    (owner_id,name,slug,registration_number,email,phone,is_verified,is_active,settings)
  values (old.applicant_id,btrim(old.lab_name),'lab-' || old.id,btrim(old.registration_number),
    old.email,old.phone,true,true,jsonb_build_object(
      'lab_type',old.lab_type,'website',old.website,'contact_person_name',old.contact_person_name,
      'home_collection',old.home_collection,'turnaround_time_hours',old.turnaround_time_hours,
      'test_catalog',old.test_catalog))
  returning id into new.lab_id;

  for branch in select value from jsonb_array_elements(old.branches) loop
    if coalesce(btrim(branch->>'address'),'') = '' then
      raise exception 'A branch address is required';
    end if;
    insert into public.lab_branches(lab_id,name,address,phone)
    values (new.lab_id,coalesce(nullif(branch->>'name',''),'Main branch'),
      concat_ws(', ',branch->>'address',nullif(branch->>'city',''),nullif(branch->>'state','')),
      coalesce(nullif(branch->>'phone',''),old.phone));

    -- The portal has one weekly schedule per organisation. The application
    -- retains the complete set of branch-specific schedules.
    if main_branch then
      for hour_row in select value from jsonb_array_elements(branch->'operating_hours') loop
        insert into public.lab_operating_hours(lab_id,day,is_open,open_time,close_time)
        values (new.lab_id,hour_row->>'day',(hour_row->>'isOpen')::boolean,
          case when (hour_row->>'isOpen')::boolean then (hour_row->>'openTime')::time end,
          case when (hour_row->>'isOpen')::boolean then (hour_row->>'closeTime')::time end);
      end loop;
      main_branch := false;
    end if;
  end loop;

  insert into public.lab_staff(lab_id,user_id,role,is_active)
    values(new.lab_id,old.applicant_id,'lab_admin',true);
  return new;
end;
$$;
revoke all on function public.provision_approved_lab() from public, anon, authenticated;
create trigger provision_approved_lab before update on public.lab_applications
  for each row execute function public.provision_approved_lab();
notify pgrst, 'reload schema';
commit;
