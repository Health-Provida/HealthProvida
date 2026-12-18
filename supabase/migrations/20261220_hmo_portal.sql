-- Apply after Phase 3. No accounts are enrolled by this migration.
begin;

-- Membership is assigned by operations, independently of user-editable profiles.
create table public.hmo_staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  hmo_id bigint not null references public.hmos(id) on delete cascade,
  display_name text check (length(btrim(display_name)) between 1 and 100),
  job_title text not null default 'HMO officer' check (length(btrim(job_title)) between 1 and 100),
  active boolean not null default true
);
create index hmo_staff_org on public.hmo_staff(hmo_id);

create table public.hmo_plans (
  hmo_id bigint not null references public.hmos(id) on delete cascade,
  code text not null check (code ~ '^[A-Za-z0-9_-]{1,40}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  coverage_summary text,
  primary key (hmo_id, code)
);

create table public.hmo_plan_providers (
  hmo_id bigint not null,
  plan_code text not null,
  clinic_id bigint not null,
  primary key (hmo_id, plan_code, clinic_id),
  foreign key (hmo_id, plan_code) references public.hmo_plans(hmo_id, code) on delete cascade,
  foreign key (clinic_id, hmo_id) references public.clinic_hmos(clinic_id, hmo_id) on delete cascade
);
create index hmo_network_clinic on public.hmo_plan_providers(clinic_id,hmo_id);

-- Trusted concierge input. Linking a clinic alone never shares an appointment.
-- Keep the patient and clinic at consent time to fail closed on reassignment.
create table public.hmo_booking_links (
  appointment_id uuid primary key references public.appointments(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  clinic_id bigint not null references public.clinics(id) on delete cascade,
  hmo_id bigint not null,
  plan_code text not null,
  reference uuid not null unique default gen_random_uuid(),
  member_suffix text not null check (member_suffix ~ '^[A-Za-z0-9]{4}$'),
  consented_at timestamptz not null,
  revoked_at timestamptz,
  requested_at timestamptz not null default now(),
  outcome text not null default 'pending' check (outcome in ('pending','verified','not_verified')),
  verified_at timestamptz,
  checked_in_at timestamptz,
  wait_minutes integer check (wait_minutes >= 0),
  rating smallint check (rating between 1 and 5),
  foreign key (hmo_id, plan_code) references public.hmo_plans(hmo_id, code),
  check ((outcome = 'pending') = (verified_at is null)),
  check (verified_at >= requested_at),
  check (revoked_at >= consented_at)
);
create index hmo_consented_bookings on public.hmo_booking_links(hmo_id,plan_code,clinic_id) where revoked_at is null;

alter table public.hmo_staff enable row level security;
alter table public.hmo_plans enable row level security;
alter table public.hmo_plan_providers enable row level security;
alter table public.hmo_booking_links enable row level security;
revoke all on public.hmo_staff, public.hmo_plans, public.hmo_plan_providers, public.hmo_booking_links
  from public, anon, authenticated;
grant select,insert,update,delete on public.hmo_staff, public.hmo_plans, public.hmo_plan_providers, public.hmo_booking_links
  to service_role;

-- Before MFA, disclose only whether this signed-in user may enrol a factor.
create function public.hmo_can_sign_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.hmo_staff s
    join public.hmos h on h.id=s.hmo_id and h.is_active
    join public.profiles p on p.id=s.user_id and p.status='active'
    join auth.users u on u.id=p.id and u.email_confirmed_at is not null
    where s.user_id=auth.uid() and s.active
  )
$$;

create function public.hmo_require_access() returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  if (auth.jwt()->>'aal') is distinct from 'aal2' or not public.hmo_can_sign_in() then
    raise exception 'HMO access and two-factor authentication required' using errcode='42501';
  end if;
  return (select hmo_id from public.hmo_staff where user_id=auth.uid());
end
$$;

create function public.hmo_workspace(p_start date, p_end date, p_reference uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  org bigint := public.hmo_require_access();
  week_start date := date_trunc('week', now() at time zone 'Africa/Lagos')::date;
begin
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 92 then
    raise exception 'Select a period of up to 93 days';
  end if;
  return (
    with network as (
      select c.id,c.practitioner_name as name,c.practitioner_category::text as kind,
        coalesce(nullif(c.city,''),nullif(c.state,''),'—') as location,c.address,c.phone,
        array(select cs.specialty from public.clinic_specialties cs where cs.clinic_id=c.id order by 1) as services,
        array(select m.plan_code from public.hmo_plan_providers m
          where m.hmo_id=org and m.clinic_id=c.id order by 1) as plans
      from public.clinic_hmos ch join public.clinics c on c.id=ch.clinic_id
      where ch.hmo_id=org and c.is_active
    ), consented as (
      select l.reference as id, 'MBR-•••'||upper(l.member_suffix) as member,
        l.clinic_id as provider,l.plan_code as plan,a.appointment_date as day,
        to_char(a.appointment_time,'HH24:MI') as time,
        case a.status::text when 'completed' then 'attended' else a.status::text end as status,
        a.created_at,a.updated_at,l.outcome,l.requested_at,l.verified_at,l.checked_in_at,l.wait_minutes,
        case when a.status::text='completed' then l.rating end as rating
      from public.hmo_booking_links l
      join public.appointments a on a.id=l.appointment_id and a.patient_id=l.patient_id and a.clinic_id=l.clinic_id
      join network n on n.id=l.clinic_id and l.plan_code=any(n.plans)
      where l.hmo_id=org and l.revoked_at is null and l.consented_at<=now()
    ), selected as (
      select * from consented where case when p_reference is not null
        then id=p_reference else day between p_start and p_end end
    ), ratings as (
      select provider, rating as stars, count(*) as count from selected
      where rating is not null and p_reference is null group by provider,rating
    )
    select jsonb_build_object(
      'account',(select jsonb_build_object('name',coalesce(s.display_name,nullif(p.full_name,''),u.email),
        'email',u.email,'title',s.job_title,'organisation',h.name,'orgId',h.id)
        from public.hmo_staff s join public.hmos h on h.id=s.hmo_id
        join public.profiles p on p.id=s.user_id join auth.users u on u.id=p.id
        where s.user_id=auth.uid() and s.hmo_id=org),
      'plans',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,
        'summary',nullif(btrim(coverage_summary),'')) order by name) from public.hmo_plans where hmo_id=org),'[]'),
      'providers',coalesce((select jsonb_agg(n order by name) from network n),'[]'),
      'bookings',coalesce((select jsonb_agg(to_jsonb(b)-'rating' order by day desc,time desc,id) from selected b),'[]'),
      'ratings',coalesce((select jsonb_agg(r) from ratings r),'[]'),
      'weeks',coalesce((select jsonb_agg(distinct monday order by monday desc) from (
        select date_trunc('week',day::timestamp)::date as monday from consented where day<week_start
      ) weeks),'[]')
    )
  );
end
$$;

create function public.hmo_update_profile(p_name text, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
declare org bigint := public.hmo_require_access();
begin
  if p_name is null or p_title is null or length(btrim(p_name)) not between 1 and 100
    or length(btrim(p_title)) not between 1 and 100 then raise exception 'Invalid profile'; end if;
  update public.hmo_staff set display_name=btrim(p_name),job_title=btrim(p_title)
    where user_id=auth.uid() and hmo_id=org;
end
$$;

create function public.hmo_contact_support(p_subject text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare org bigint := public.hmo_require_access();
begin
  if p_subject is null or p_message is null or length(btrim(p_subject)) not between 1 and 120
    or length(btrim(p_message)) not between 1 and 3000 then raise exception 'Invalid message'; end if;
  insert into public.contact_messages(sender_name,sender_email,sender_type,subject,message)
  select coalesce(s.display_name,nullif(p.full_name,''),u.email),u.email,'provider',
    '[HMO '||org||'] '||btrim(p_subject),btrim(p_message)
  from public.hmo_staff s join public.profiles p on p.id=s.user_id join auth.users u on u.id=s.user_id
  where s.user_id=auth.uid() and s.hmo_id=org;
end
$$;

revoke all on function public.hmo_require_access(),public.hmo_can_sign_in(),
  public.hmo_workspace(date,date,uuid),public.hmo_update_profile(text,text),
  public.hmo_contact_support(text,text) from public,anon,authenticated;
grant execute on function public.hmo_can_sign_in(),public.hmo_workspace(date,date,uuid),
  public.hmo_update_profile(text,text),public.hmo_contact_support(text,text) to authenticated;
commit;
