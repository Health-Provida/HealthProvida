-- Imaging access, capacity, settlement, reports and review workflows for Supabase.
-- Requires the two existing imaging migrations, Auth, Storage and provider applications.
begin;
set local lock_timeout='5s';
create schema imaging_private;
revoke all on schema imaging_private from public,anon,authenticated;
create table imaging_private.sessions (
  actor uuid not null, session_id uuid not null, last_active timestamptz not null default now(),
  primary key(actor,session_id)
);
create table imaging_private.challenges (
  actor uuid not null, purpose text not null, scope text not null, session_id uuid not null,
  digest text, sent timestamptz, attempts int not null default 0, locked_until timestamptz,
  window_start timestamptz not null default now(), sends int not null default 0,
  primary key(actor,purpose)
);
create function public.imaging_authenticated() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from imaging_private.sessions s where s.actor=auth.uid()
   and s.session_id=(auth.jwt()->>'session_id')::uuid and last_active>now()-interval '12 hours')
$$;
revoke all on function public.imaging_authenticated() from public;
grant execute on function public.imaging_authenticated() to authenticated;

alter table imaging_centers
 add column lifecycle text not null default 'Awaiting approval'
 check(lifecycle in ('Awaiting approval','Verified','Suspended','Delisted','Rejected')),
 add column licence text, add column regulator text, add column verified_at timestamptz,
 add column expires_at timestamptz, add column plans text[] not null default '{}',
 add column schedule_time time default '07:00', add column availability_actor uuid,
 add column locations jsonb not null default '{}',
 add column policy jsonb not null default '{"cutoff_hours":0,"refund_percent":100,"fee_kobo":0}',
 add column offers jsonb not null default '{}';
grant update(locations,schedule_time) on imaging_centers to authenticated;
alter table imaging_staff add column location text;
grant update(location) on imaging_staff to authenticated;
alter table imaging_appointments add column intent text default 'Unknown',
 add column eligibility text default 'Unconfirmed', add column policy jsonb not null default '{}',
 add column change_reason text, add column checked_by uuid, add column checked_at timestamptz;
alter table imaging_orders add column assigned_to uuid, add column report_version int default 0;
alter table imaging_blockouts add column location text not null default '',
 drop constraint imaging_blockouts_clinic_id_day_key,add unique(clinic_id,day,location);

create table public.imaging_catalog (
 code text primary key, name text not null, modality text not null, synonyms text[] default '{}',
 preparation text, approved_by uuid
);
alter table imaging_catalog enable row level security;
revoke all on imaging_catalog from public,anon,authenticated;
grant select on imaging_catalog to authenticated;
create policy catalog_staff on imaging_catalog for select to authenticated using(public.imaging_authenticated());
alter table imaging_services add column catalog_code text references imaging_catalog,
 add column accessibility text, add column price_type text not null default 'Fixed'
 check(price_type in ('Fixed','From','Agreement')),add column updated_at timestamptz default now(),
 add column price_checked_at timestamptz default now();
grant update(catalog_code,accessibility,price_type) on imaging_services to authenticated;
create table imaging_private.margins(service_id uuid references imaging_services,agreement text,
 margin_kobo bigint check(margin_kobo>=0), primary key(service_id,agreement));
alter table imaging_transactions add column fees numeric(12,2) default 0, add column gateway_status text,
 add column scheduled_settlement timestamptz, add column refund_status text, add column refund_amount numeric(12,2);
alter table imaging_checkouts add column booker uuid, add column payer uuid, add column source text,
 add column policy jsonb, add column scan_kobo bigint, add column margin_kobo bigint, add column fee_kobo bigint;
create table imaging_private.audit(id bigint generated always as identity, clinic_id bigint, actor uuid,
 action text, entity text, reason text, recorded_at timestamptz default now());
create table imaging_private.events(id bigint generated always as identity,clinic_id bigint,category text default 'imaging',
 event text, subject uuid, source text, recorded_at timestamptz default now(), unique(event,subject));
create table imaging_private.jobs(
 key text primary key, clinic_id bigint, appointment_id uuid, recipient text not null, kind text not null,
 due timestamptz default now(), attempts integer default 0, sent timestamptz, cancelled boolean default false,
 lease_until timestamptz, failed_at timestamptz
);
create index imaging_due on imaging_private.jobs(due) where sent is null and not cancelled;
create table imaging_private.reports(
 order_id uuid references imaging_orders, version int, path text unique not null, uploader uuid not null,
 iv text not null, digest text not null, created_at timestamptz default now(), released_at timestamptz,
 revoked_at timestamptz, primary key(order_id,version), unique(order_id,digest)
);
-- Keep existing report paths immutable. A private worker verifies an encrypted copy
-- against each original before switching downloads to it. No object is deleted.
alter table imaging_private.reports add column legacy boolean not null default false,
 add column encrypted_path text unique;
create table imaging_private.legacy_members (
 clinic_id bigint not null, actor uuid not null, primary key(clinic_id,actor)
);
insert into imaging_private.legacy_members
 select i.clinic_id,c.owner_id from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
 where c.is_active and c.owner_id is not null
 union select clinic_id,user_id from public.imaging_staff where active;
with branches as (
 select clinic_id,min(location) as branch from (
 select clinic_id,location from public.imaging_appointments union select clinic_id,location from public.imaging_services
 ) v group by clinic_id having count(distinct location)=1
)
update public.imaging_staff s set location=b.branch from branches b where b.clinic_id=s.clinic_id and s.active;
update public.imaging_orders o set assigned_to=x.user_id from (
 select a.id,(array_agg(s.user_id))[1] as user_id from public.imaging_appointments a
 join public.imaging_staff s on s.clinic_id=a.clinic_id and s.location=a.location and s.active and s.role='Imaging Staff'
 group by a.id having count(*)=1
) x where o.appointment_id=x.id;
insert into imaging_private.reports(order_id,version,path,uploader,iv,digest,legacy,released_at,created_at)
 select o.id,1,o.result_path,u.id,'','legacy/'||o.id,true,
 case when o.status='Completed' then now() end,o.created_at
 from public.imaging_orders o join storage.objects b on b.bucket_id='imaging-results' and b.name=o.result_path
 join auth.users u on u.id::text=b.owner_id
 where split_part(b.name,'/',1)=o.clinic_id::text and split_part(b.name,'/',2)=o.id::text;
do $preserve$
begin
 if exists(select from public.imaging_orders o where o.result_path is not null and not exists(
  select from imaging_private.reports r where r.order_id=o.id and r.path=o.result_path)) then
  raise exception 'Legacy report without a confirmed object and uploader. No changes applied.';
 end if;
end $preserve$;
update public.imaging_orders o set report_version=1,assigned_to=coalesce((
 select s.user_id from public.imaging_staff s where s.clinic_id=o.clinic_id and s.active
 and s.role='Imaging Staff' and s.user_id=r.uploader),o.assigned_to)
 from imaging_private.reports r where r.order_id=o.id and r.legacy;
create table imaging_private.shares(
 id uuid primary key default gen_random_uuid(), order_id uuid references imaging_orders, version int not null,
 provider uuid not null, patient uuid not null, expires_at timestamptz default now()+interval '7 days', revoked_at timestamptz,
 foreign key(order_id,version) references imaging_private.reports
);
create table imaging_private.applications(
 id uuid primary key, actor uuid, email text not null, draft jsonb, step int, status text default 'Draft',
 reviewer uuid, reason text, flags text[], clinic_id bigint, updated_at timestamptz default now(),
 claim_expires timestamptz, signed_at timestamptz
);
create table imaging_private.promotions(
 id uuid primary key default gen_random_uuid(), clinic_id bigint references imaging_centers, district text not null,
 category text not null, starts date not null, ends date not null check(ends>=starts)
);
create table imaging_private.letters(
 clinic_id bigint references imaging_centers,plan text,price numeric not null, signer uuid, signed_at timestamptz default now(),
 primary key(clinic_id,plan,signer)
);
create table imaging_private.bank_changes(
 clinic_id bigint primary key references imaging_centers,verified_name text not null, recipient text not null,
 actor uuid, requested_at timestamptz default now(),available_at timestamptz default now()+interval '24 hours'
);
create table imaging_private.edits(id uuid primary key default gen_random_uuid(), clinic_id bigint references imaging_centers,
 actor uuid, changes jsonb, submitted timestamptz default now(), decision text, reviewer uuid, reason text);
create table imaging_private.feedback(appointment_id uuid primary key references imaging_appointments,
 clinic_id bigint, ratings jsonb not null, review text, reply text, reported text, created_at timestamptz default now());

create function public.imaging_badge() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
 join public.profiles p on p.id=auth.uid() and p.status='active'
 where c.is_active and i.lifecycle='Verified' and i.expires_at>now() and
 (c.owner_id=auth.uid() or exists(select from public.imaging_staff s where s.clinic_id=c.id and s.active and s.user_id=auth.uid())))
$$;
revoke all on function imaging_badge() from public;
grant execute on function imaging_badge() to authenticated;
create or replace function public.imaging_role(center_id bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case when c.owner_id=auth.uid() then 'Provider Owner' else s.role end
  from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
  join public.profiles p on p.id=auth.uid() and p.status='active'
  left join public.imaging_staff s on s.clinic_id=c.id and s.user_id=p.id and s.active
  where i.clinic_id=center_id and c.is_active and public.imaging_authenticated() and
   ((i.lifecycle='Verified' and i.expires_at>now()) or (i.lifecycle='Awaiting approval' and i.verified_at is null
     and exists(select from imaging_private.legacy_members m where m.clinic_id=i.clinic_id and m.actor=auth.uid())))
$$;


create function public.imaging_scope(cid bigint, branch text, booking uuid default null)
 returns boolean language sql stable security definer set search_path='' as $$
 select public.imaging_role(cid)='Provider Owner' or exists(
  select from public.imaging_staff s where s.clinic_id=cid and s.user_id=auth.uid() and s.active
  and public.imaging_role(cid)=s.role and s.location=branch and
  (booking is null or s.role='Front Desk' or exists(select from public.imaging_orders o
    where o.appointment_id=booking and o.assigned_to=auth.uid())))
$$;
revoke all on function imaging_scope from public;
grant execute on function imaging_scope to authenticated;
alter policy center_bookings on imaging_appointments using (imaging_scope(clinic_id,location,id));
alter policy center_orders on imaging_orders using (imaging_role(clinic_id)='Provider Owner' or
 (imaging_role(clinic_id)='Imaging Staff' and assigned_to=auth.uid() and
 exists(select from imaging_appointments a where a.id=appointment_id)));
alter policy center_calendar on imaging_blockouts using (imaging_role(clinic_id) is not null and (location='' or imaging_scope(clinic_id,location)));
alter policy center_catalog on imaging_services using (imaging_scope(clinic_id,location));
alter policy center_inbox on imaging_notices using(user_id=auth.uid() and imaging_role(clinic_id) is not null and
 (imaging_role(clinic_id)='Provider Owner' or
 exists(select from imaging_appointments a where left(a.id::text,8)=split_part(detail,' ',1)) or
 exists(select from imaging_orders o where left(o.id::text,8)=split_part(detail,' ',1))));
revoke update(reply) on imaging_replies from authenticated;
create function public.imaging_assign(order_key uuid,staff_key uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.imaging_orders o set assigned_to=s.user_id from public.imaging_staff s,public.imaging_appointments a
 where o.id=order_key and o.appointment_id=a.id and o.clinic_id=s.clinic_id and s.id=staff_key and s.active
 and s.role='Imaging Staff' and s.location=a.location and public.imaging_role(o.clinic_id)='Provider Owner'
 and o.status in ('New','Accepted','Scan performed','Processing');
 if not found then raise exception 'Select active imaging staff at this location'; end if;
end $$;
revoke all on function imaging_assign from public;
grant execute on function imaging_assign to authenticated;

-- Serialise all competing mutations on the same center. Count concurrent units at each
-- start boundary, including bookings from other modalities using the same equipment pool.
create function imaging_private.available(cid bigint, branch text, at_time timestamptz, minutes int,
 except_id uuid default null) returns boolean language sql stable set search_path='' as $$
 with settings as (
   select i.locations->branch cfg,i.hours,(at_time at time zone 'Africa/Lagos') local_start
   from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
   where i.clinic_id=cid and c.is_active and i.lifecycle='Verified' and i.expires_at>greatest(now(),at_time) and not i.paused
 ), limits as (
   select coalesce(cfg->'hours',hours)->(extract(isodow from local_start)::int::text) h,local_start,
    coalesce((cfg->>'capacity')::int,1) capacity,coalesce((cfg->>'buffer')::int,0) buffer,
    coalesce((cfg->>'notice')::int,0) notice from settings
 ), occupied as (
   select a.starts_at t,a.duration d from public.imaging_appointments a
    where a.clinic_id=cid and a.location=branch and a.id is distinct from except_id and a.status not in ('No-show','Cancelled')
   union all select x.starts_at,x.duration from public.imaging_checkouts x
    where x.clinic_id=cid and x.location=branch and x.state='pending' and x.expires_at>now()
 )
 select exists(select from limits l where capacity between 1 and 100 and buffer>=0 and notice>=0
  and at_time>now()+make_interval(mins=>notice) and local_start::time>=(h->>'open')::time
  and local_start+make_interval(mins=>minutes+buffer)<=local_start::date+(h->>'close')::time
  and not exists(select from public.imaging_blockouts b where b.clinic_id=cid and b.day=local_start::date and b.location in ('',branch))
  and not exists(select from (select at_time t union select t from occupied where t>at_time and t<at_time+make_interval(mins=>minutes+buffer)) points
   where (select count(*) from occupied x where x.t<=points.t and x.t+make_interval(mins=>x.d+buffer)>points.t)>=capacity))
$$;
create index imaging_resources on imaging_appointments(clinic_id,location,starts_at);
create index imaging_pending_resources on imaging_checkouts(clinic_id,location,starts_at) where state='pending';
drop function public.imaging_slots(uuid,date);
create function public.imaging_slots(service_key uuid,scan_day date)
returns table(starts_at timestamptz,ends_at timestamptz,schedule jsonb,slot_resource jsonb)
language sql stable security definer set search_path='' as $$
 with settings as (
 select s.*,coalesce(i.locations->s.location->'hours',i.hours)->(extract(isodow from scan_day)::int::text) h,
 coalesce((i.locations->s.location->>'buffer')::int,0) buffer
 from public.imaging_services s join public.imaging_centers i using(clinic_id)
 where s.id=service_key and s.active and s.confirmed
 )
 select t,t+make_interval(mins=>duration),jsonb_build_object('resourceType','Schedule','id',s.id,'active',true,
 'actor',jsonb_build_array(jsonb_build_object('display',s.location))),
 jsonb_build_object('resourceType','Slot','schedule',jsonb_build_object('reference','Schedule/'||s.id),
 'status','free','start',t,'end',t+make_interval(mins=>duration))
 from settings s cross join lateral generate_series((scan_day+(h->>'open')::time) at time zone 'Africa/Lagos',
 (scan_day+(h->>'close')::time) at time zone 'Africa/Lagos',make_interval(mins=>greatest(1,duration+buffer))) t
 where imaging_private.available(s.clinic_id,s.location,t,s.duration) order by t
$$;
drop function public.imaging_directory();
create function public.imaging_directory()
returns table(service_id uuid,center_name text,address text,service text,category text,location text,price numeric,
 duration int,turnaround text,clinic_id bigint,paused boolean,licence text,regulator text,verified_at timestamptz,
 hours jsonb,plans text[],rating numeric,price_type text,updated_at timestamptz,synonyms text[],preparation text,
 accessibility text,next_available timestamptz,fee numeric,promotion jsonb)
language sql stable security definer set search_path='' as $$
 select s.id,c.practitioner_name,c.address,s.name,s.category,s.location,s.price,s.duration,s.turnaround,i.clinic_id,
 i.paused,i.licence,i.regulator,i.verified_at,coalesce(i.locations->s.location->'hours',i.hours),i.plans,
 (select round(avg((r.ratings->>'Overall')::numeric),1) from imaging_private.feedback r where r.clinic_id=i.clinic_id),
 s.price_type,s.updated_at,k.synonyms,case when k.approved_by is not null then k.preparation end,s.accessibility,
 (select starts_at from generate_series(0,30) d cross join lateral public.imaging_slots(s.id,(now() at time zone 'Africa/Lagos')::date+d) limit 1),
 coalesce((i.policy->>'fee_kobo')::numeric,0)/100,
 (select to_jsonb(p) from imaging_private.promotions p where p.clinic_id=i.clinic_id and p.category=s.category
 and (now() at time zone 'Africa/Lagos')::date between p.starts and p.ends and position(lower(p.district) in lower(c.address))>0 order by p.starts desc limit 1)
 from public.imaging_services s join public.imaging_centers i using(clinic_id)
 join public.clinics c on c.id=i.clinic_id left join public.imaging_catalog k on k.code=s.catalog_code
 where c.is_active and i.lifecycle='Verified' and i.expires_at>now() and s.active and s.confirmed
 order by c.practitioner_name,s.name,s.id
$$;
revoke all on function imaging_directory(),imaging_slots(uuid,date) from public;
grant execute on function imaging_directory(),imaging_slots(uuid,date) to anon,authenticated;

drop trigger imaging_hold_guard on imaging_appointments;
drop function imaging_protect_hold();
drop function imaging_book(bigint,uuid,text,timestamptz,uuid);
create or replace function public.imaging_book(center_id bigint, service_key uuid, patient_name text, slot timestamptz, booking_id uuid default null, change_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  center public.imaging_centers;
  svc public.imaging_services;
  booking public.imaging_appointments;
  local_start timestamp := slot at time zone 'Africa/Lagos';
  local_end timestamp;
  hours jsonb;
begin
  if coalesce(public.imaging_role(center_id),'') not in ('Provider Owner','Front Desk') then raise exception 'Booking access required'; end if;
  select * into strict center from public.imaging_centers where clinic_id=center_id for update;
  if center.paused or slot<=now() or slot is null then raise exception 'Bookings paused or slot in the past'; end if;
  if booking_id is null then
    select * into strict svc from public.imaging_services where clinic_id=center_id and id=service_key and active for share;
    booking.service_id:=svc.id; booking.duration:=svc.duration; booking.location:=svc.location;
  else
    select * into strict booking from public.imaging_appointments where id=booking_id and clinic_id=center_id for update;
    if booking.status not in ('Confirmed','Rescheduled','Checked in') or
       exists(select from public.imaging_orders where appointment_id=booking_id and status not in ('New','Accepted'))
       then raise exception 'Cannot reschedule this booking'; end if;
  end if;
  if not public.imaging_scope(center_id,booking.location) then raise exception 'Location access required'; end if;
  if booking_id is not null and (coalesce(trim(change_note),'')='' or
    now()>=booking.starts_at-make_interval(hours=>coalesce((booking.policy->>'cutoff_hours')::int,0)))
    then raise exception 'Change reason required or cutoff passed'; end if;
  if not imaging_private.available(center_id,booking.location,slot,booking.duration,booking_id) then
    raise exception 'That scan slot is unavailable'; end if;
  if booking_id is null then
    insert into public.imaging_appointments(clinic_id,service_id,patient,service,location,price,duration,turnaround,starts_at)
      values(center_id,svc.id,trim(patient_name),svc.name,svc.location,svc.price,svc.duration,svc.turnaround,slot) returning id into booking_id;
    insert into public.imaging_orders(clinic_id,appointment_id) values(center_id,booking_id);
  else
    update public.imaging_appointments set starts_at=slot,status='Rescheduled',change_reason=trim(change_note),code=upper(left(gen_random_uuid()::text,6)),intent='Unknown',checked_at=null,checked_by=null where id=booking_id;
  end if;
  return booking_id;
end $$;

drop function imaging_attendance(uuid,text,text);
create or replace function public.imaging_attendance(booking_id uuid, next_status text, reason text default null,pass_code text default null,center_id bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.imaging_appointments;
begin
  select * into strict a from public.imaging_appointments where id=booking_id for update;
  if coalesce(public.imaging_role(a.clinic_id),'') not in ('Provider Owner','Front Desk') then raise exception 'Booking access required'; end if;
  if not public.imaging_scope(a.clinic_id,a.location,a.id) then raise exception 'Location access required'; end if;
  if a.status not in ('Confirmed','Rescheduled','Checked in') then raise exception 'This booking is closed'; end if;
  case next_status
    when 'Checked in' then
      if center_id is distinct from a.clinic_id or pass_code is distinct from a.code or a.status='Checked in' or (a.starts_at at time zone 'Africa/Lagos')::date<>(now() at time zone 'Africa/Lagos')::date then raise exception 'Check in on the scheduled day only'; end if;
    when 'Attended','No-show' then
      if now()-a.starts_at not between interval '15 minutes' and interval '48 hours' then raise exception 'Outside attendance window'; end if;
    when 'Cancelled' then
      if now()>=a.starts_at-make_interval(hours=>coalesce((a.policy->>'cutoff_hours')::int,0)) then raise exception 'Cancellation cutoff passed'; end if;
      if coalesce(trim(reason),'')='' then raise exception 'Cancellation reason required'; end if;
    else raise exception 'Invalid booking action';
  end case;
  if next_status in ('Cancelled','No-show') then
    update public.imaging_orders set status='Cancelled' where appointment_id=a.id and status in ('New','Accepted');
    if not found then raise exception 'Cannot cancel after a scan'; end if;
  end if;
  update public.imaging_appointments set status=next_status,checked_at=case when next_status='Checked in' then now() else checked_at end,checked_by=case when next_status='Checked in' then auth.uid() else checked_by end,cancellation_reason=case when next_status='Cancelled' then trim(reason) end where id=a.id;
end $$;

create or replace function public.imaging_advance(order_key uuid, next_status text, report text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.imaging_orders; a public.imaging_appointments;
begin
  select * into strict a from public.imaging_appointments where id=(select appointment_id from public.imaging_orders where id=order_key) for update;
  if coalesce(public.imaging_role(a.clinic_id),'') not in ('Provider Owner','Imaging Staff') then raise exception 'Imaging access required'; end if;
  select * into strict o from public.imaging_orders where id=order_key for update;
  if not public.imaging_scope(a.clinic_id,a.location,a.id) then raise exception 'Assignment required'; end if;
  if o.status='Completed' and next_status='Completed' and report is null then return; end if;
  if next_status is null or next_status is distinct from (case o.status
    when 'New' then 'Accepted' when 'Accepted' then 'Scan performed'
    when 'Scan performed' then 'Processing' when 'Processing' then 'Result ready'
    when 'Result ready' then 'Completed' end) then raise exception 'Invalid order transition'; end if;
  if next_status='Scan performed' and a.status not in ('Checked in','Attended') then raise exception 'Check in the patient first'; end if;
  if next_status='Result ready' then
    if report is null or not exists(select from imaging_private.reports r join storage.objects b on b.name=r.path
         where r.order_id=o.id and r.version=o.report_version+1 and r.path=report and r.uploader=auth.uid() and b.bucket_id='imaging-results')
       then raise exception 'Upload the report for this order first'; end if;
    update public.imaging_orders set report_version=report_version+1 where id=o.id;
  elsif report is not null then raise exception 'Unexpected report'; end if;
  if next_status='Completed' then
    update imaging_private.reports set released_at=now() where order_id=o.id and version=o.report_version
      and revoked_at is null and path=o.result_path and uploader=auth.uid();
    if not found then raise exception 'Only the uploader may release the linked report'; end if;
  end if;
  update public.imaging_orders set status=next_status,result_path=coalesce(report,result_path) where id=order_key;
end $$;

revoke all on function imaging_book,imaging_attendance from public,anon;
grant execute on function imaging_book,imaging_attendance to authenticated;
drop function begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint);
create or replace function public.begin_imaging_checkout(patient_key uuid, patient_name text, service_key uuid,
  slot timestamptz, expected_kobo bigint,attribution text default 'directory')
returns public.imaging_checkouts language plpgsql security definer set search_path='' as $$
declare s public.imaging_services; h public.imaging_checkouts; rules jsonb; fee bigint;
begin
  if not exists(select from public.profiles where id=patient_key and status='active')
    then raise exception 'Active account required'; end if;
  perform 1 from public.imaging_centers where clinic_id=(
    select clinic_id from public.imaging_services where id=service_key) for update;
  select * into strict s from public.imaging_services where id=service_key for share;
  select * into h from public.imaging_checkouts where patient_id=patient_key and service_id=service_key
    and starts_at=slot and state='pending' and expires_at>now() for update;
  if found and h.amount_kobo=expected_kobo then return h; end if;
  select policy into rules from public.imaging_centers where clinic_id=s.clinic_id;
  fee:=coalesce((rules->>'fee_kobo')::bigint,0);
  if expected_kobo is distinct from (s.price*100)::bigint+fee or
    not exists(select from public.imaging_slots(service_key,(slot at time zone 'Africa/Lagos')::date) where starts_at=begin_imaging_checkout.slot)
    then raise exception 'Scan or price unavailable'; end if;
  insert into public.imaging_checkouts(patient_id,patient,clinic_id,service_id,service,location,duration,
    turnaround,starts_at,amount_kobo,expires_at,booker,payer,policy,scan_kobo,fee_kobo,margin_kobo,source)
  values(patient_key,trim(patient_name),s.clinic_id,s.id,s.name,s.location,s.duration,s.turnaround,slot,
    expected_kobo,least(now()+interval '10 minutes',slot),patient_key,patient_key,rules,expected_kobo-fee,fee,
    coalesce((select margin_kobo from imaging_private.margins where service_id=s.id and agreement='self'),0),
    case when attribution in ('button','qr','link','promoted') then attribution else 'directory' end) returning * into h;
  insert into imaging_private.events(clinic_id,event,subject,source) values(s.clinic_id,'slot_held',substring(h.reference from 5)::uuid,h.source);
  return h;
end $$;

revoke all on function begin_imaging_checkout from public,anon,authenticated;
grant execute on function begin_imaging_checkout to service_role;
create or replace function public.settle_imaging_checkout(ref text, paid_amount bigint, paid_currency text, succeeded boolean)
returns public.imaging_checkouts language plpgsql security definer set search_path='' as $$
declare h public.imaging_checkouts; booking uuid;
begin
  perform 1 from public.imaging_centers where clinic_id=(
    select clinic_id from public.imaging_checkouts where reference=ref) for update;
  select * into strict h from public.imaging_checkouts where reference=ref for update;
  if h.state in ('completed','review') then return h; end if;
  if succeeded is not true then
    update public.imaging_checkouts set state=case when expires_at>now() then 'pending' else 'failed' end where reference=ref returning * into h;
    return h;
  end if;
  if h.state<>'pending' or h.expires_at<=now() or paid_amount is distinct from h.amount_kobo
    or paid_currency is distinct from 'NGN' or not exists(select from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
      where i.clinic_id=h.clinic_id and i.lifecycle='Verified' and c.is_active and i.expires_at>now()) then
    update public.imaging_checkouts set state='review' where reference=ref returning * into h;
    insert into public.contact_messages(sender_name,sender_email,sender_type,subject,message)
    select 'Imaging',email,'provider','Payment reconciliation',h.reference from public.profiles where id=h.patient_id;
    return h;
  end if;
  update public.imaging_checkouts set state='completed' where reference=ref;
  insert into public.imaging_appointments(clinic_id,service_id,patient_id,patient,service,location,price,
    duration,turnaround,starts_at,payment,policy)
  values(h.clinic_id,h.service_id,h.patient_id,h.patient,h.service,h.location,coalesce(h.scan_kobo,h.amount_kobo)/100.0,
    h.duration,h.turnaround,h.starts_at,'Paid',coalesce(h.policy,'{}')) returning id into booking;
  insert into public.imaging_orders(clinic_id,appointment_id) values(h.clinic_id,booking);
  insert into public.imaging_transactions(clinic_id,appointment_id,amount,status,reference,fees,gateway_status,scheduled_settlement)
    values(h.clinic_id,booking,h.amount_kobo/100.0,'Paid',ref,(coalesce(h.fee_kobo,0)+coalesce(h.margin_kobo,0))/100.0,'success',
      now()+make_interval(days=>(h.policy->>'settlement_days')::int));
  insert into imaging_private.events(clinic_id,event,subject,source) values(h.clinic_id,'payment',booking,h.source);
  insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind)
    select 'receipt/'||booking,h.clinic_id,booking,email,'Receipt' from public.profiles where id=h.patient_id;
  update public.imaging_checkouts set appointment_id=booking where reference=ref returning * into h;
  return h;
end $$;

drop policy imaging_patient_report on storage.objects;
drop policy imaging_download on storage.objects;
drop policy imaging_upload on storage.objects;
-- Report ciphertext is only reachable via the authenticated edge function.
update storage.buckets set allowed_mime_types=array['application/octet-stream'],file_size_limit=10485776 where id='imaging-results';
create policy verification_insert on storage.objects for insert to authenticated with check (
 bucket_id='imaging-verification' and exists(select from public.imaging_centers i where i.clinic_id::text=split_part(name,'/',1)
 and public.imaging_role(i.clinic_id)='Provider Owner'));
create policy verification_read on storage.objects for select to authenticated using (
 bucket_id='imaging-verification' and exists(select from public.imaging_centers i where i.clinic_id::text=split_part(name,'/',1)
 and public.imaging_role(i.clinic_id)='Provider Owner'));
drop function my_imaging_scans();
create or replace function public.my_imaging_scans()
returns table (reference text, state text, service_id uuid, patient text, center_name text, address text,
  service text, location text, price numeric, starts_at timestamptz, turnaround text, expires_at timestamptz,
  code text, booking_status text, order_status text, payment text, report_id uuid,appointment_id uuid,intent text,reviewed boolean,policy jsonb,clinic_id bigint)
language sql stable security definer set search_path='' as $$
  select h.reference,h.state,h.service_id,h.patient,c.practitioner_name,c.address,h.service,h.location,
    h.amount_kobo/100.0,coalesce(a.starts_at,h.starts_at),h.turnaround,h.expires_at,
    a.code,a.status,case when o.status='New' then 'Placed' else o.status end,t.status,
    case when o.status='Completed' and exists(select from imaging_private.reports r where r.order_id=o.id
    and r.version=o.report_version and r.revoked_at is null and r.released_at is not null) then o.id end,
    a.id,a.intent,exists(select from imaging_private.feedback f where f.appointment_id=a.id),h.policy,h.clinic_id
  from public.imaging_checkouts h join public.clinics c on c.id=h.clinic_id
  join public.profiles p on p.id=h.patient_id and p.status='active'
  left join public.imaging_appointments a on a.id=h.appointment_id and a.patient_id=p.id
  left join public.imaging_orders o on o.appointment_id=a.id
  left join public.imaging_transactions t on t.reference=h.reference
  where h.patient_id=auth.uid() and (h.state in ('completed','review') or (h.state='pending' and h.expires_at>now()))
  order by coalesce(a.starts_at,h.starts_at) desc
$$;

revoke all on function my_imaging_scans() from public,anon;
grant execute on function my_imaging_scans() to authenticated;

create function imaging_private.calendar_change() returns trigger language plpgsql security definer set search_path='' as $$
declare cid bigint:=coalesce(new.clinic_id,old.clinic_id);
begin
 if tg_table_name='imaging_blockouts' then
  perform 1 from public.imaging_centers where clinic_id=cid for update;
  if tg_op='INSERT' and (exists(select from public.imaging_appointments a where a.clinic_id=cid and
     (new.location='' or new.location=a.location) and (a.starts_at at time zone 'Africa/Lagos')::date=new.day and a.status not in ('Cancelled','No-show'))
     or exists(select from public.imaging_checkouts h where h.clinic_id=cid and h.state='pending' and h.expires_at>now() and
     (new.location='' or new.location=h.location) and (h.starts_at at time zone 'Africa/Lagos')::date=new.day))
     then raise exception 'Resolve affected bookings or wait for active holds before blocking'; end if;
 elsif tg_table_name='imaging_services' then
   new.updated_at:=now();
   if new.confirmed and (not old.confirmed or old.price<>new.price or tg_op='UPDATE') then new.price_checked_at:=now(); end if;
 else
   new.availability_actor:=auth.uid(); new.confirmed_at:=now();
   if exists(select from jsonb_each(new.locations) j where (j.value->>'capacity')::int not between 1 and 100
     or (j.value->>'notice')::int not between 0 and 43200 or (j.value->>'buffer')::int not between 0 and 720)
     then raise exception 'Invalid location schedule'; end if;
 end if;
 insert into imaging_private.audit(clinic_id,actor,action,entity) values(cid,auth.uid(),'availability_updated',tg_table_name);
 insert into imaging_private.events(clinic_id,event,subject) values(cid,'availability_updated',gen_random_uuid());
 return coalesce(new,old);
end $$;
create trigger record_block before insert or delete on imaging_blockouts for each row execute function imaging_private.calendar_change();
create trigger record_schedule before update of hours,locations,paused,confirmed_at on imaging_centers for each row execute function imaging_private.calendar_change();
create trigger record_service before update on imaging_services for each row execute function imaging_private.calendar_change();

create function imaging_private.track_scan() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.imaging_appointments; target text; prefix text; activity text; is_order boolean:=tg_table_name='imaging_orders';
begin
 if is_order then select * into a from public.imaging_appointments where id=new.appointment_id;
 else a:=new; end if;
 activity:=case when is_order then 'order/' else 'appointment/' end||new.status;
 prefix:=a.id||'/'||a.code||'/';
 insert into imaging_private.audit(clinic_id,actor,entity,action,reason) values(a.clinic_id,auth.uid(),a.id,activity,
 case when new.status='Cancelled' then a.cancellation_reason when new.status='Rescheduled' then a.change_reason end);
 insert into imaging_private.events(clinic_id,subject,event) values(a.clinic_id,a.id,activity) on conflict do nothing;
 select email into target from public.profiles where id=a.patient_id;
 if not is_order and new.status in ('Cancelled','No-show','Rescheduled','Attended') then
   update imaging_private.jobs set cancelled=true where appointment_id=a.id and sent is null and kind in ('24-hour reminder','Two-hour reminder','Attendance overdue');
 end if;
 if not is_order and new.status in ('Cancelled','No-show') then
   update public.imaging_transactions set refund_status='Pending',status='Refund pending',
    refund_amount=round(amount*coalesce((a.policy->>'refund_percent')::numeric,100)/100,2)
    where appointment_id=a.id and status in ('Paid','Settled') and coalesce((a.policy->>'refund_percent')::numeric,100)>0;
 end if;
 if not is_order and new.status in ('Confirmed','Rescheduled') then
   insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind,due)
   select prefix||kind,a.clinic_id,a.id,p.email,kind,due from public.clinics c join public.profiles p on c.owner_id=p.id
   cross join lateral (values ('Attendance overdue',a.starts_at+interval '48 hours'),('Appointment alert',now())) j(kind,due)
   where c.id=a.clinic_id and p.email is not null on conflict do nothing;
   if target is not null then
    insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind,due)
    select prefix||kind,a.clinic_id,a.id,target,kind,due from (values ('24-hour reminder',a.starts_at-interval '24 hours'),
      ('Two-hour reminder',a.starts_at-interval '2 hours')) j(kind,due) where due>now() on conflict do nothing;
   end if;
 end if;
 if target is not null and not (is_order and new.status in ('New','Result ready','Cancelled')) then
   insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind)
   values(prefix||activity,a.clinic_id,a.id,target,case when is_order and new.status='Completed' then 'Result ready'
    when is_order then 'Progress' else new.status end) on conflict do nothing;
   if new.status in ('Completed','Attended') then
     insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind)
     values('review/'||a.id,a.clinic_id,a.id,target,'Review') on conflict do nothing;
   end if;
 end if;
 return new;
end $$;
create trigger track_imaging_order after insert or update of status on imaging_orders for each row execute function imaging_private.track_scan();
create trigger track_imaging_appointment after insert or update of status on imaging_appointments for each row execute function imaging_private.track_scan();
-- Direct clinic writes must not publish regulated edits or expose stale public listings.
create function public.imaging_visible(center_id bigint) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.imaging_centers i where i.clinic_id=center_id
  and (i.lifecycle<>'Verified' or i.expires_at is null or i.expires_at<=now()))
$$;
revoke all on function public.imaging_visible from public;
grant execute on function public.imaging_visible to anon,authenticated;
create policy imaging_public_visibility on public.clinics as restrictive for select to anon using(public.imaging_visible(id));
create policy imaging_member_visibility on public.clinics as restrictive for select to authenticated using(public.imaging_visible(id) or public.has_admin_write() or public.imaging_role(id) is not null);
create policy imaging_staff_clinic_details on public.clinics for select to authenticated using(public.imaging_role(id) is not null);
create function imaging_private.lock_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and old.owner_id=auth.uid() and exists(select from public.imaging_centers where clinic_id=old.id)
   and (new.practitioner_name,new.address,new.phone,new.email,new.description,new.is_active,new.owner_id)
     is distinct from (old.practitioner_name,old.address,old.phone,old.email,old.description,old.is_active,old.owner_id)
  then raise exception 'Submit regulated changes for imaging verification'; end if;
 return new;
end $$;
create trigger imaging_approved_profile before update on public.clinics for each row execute function imaging_private.lock_profile();
-- An approval through the generic provider endpoint must not bypass the second officer.
create function imaging_private.approval_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='approved' and old.status='pending' and old.operating_hours->7->'imaging' is not null
  and current_setting('imaging.reviewed',true) is distinct from old.id::text then raise exception 'Imaging verification required'; end if;
 return new;
end $$;
create trigger imaging_approval before update of status on public.provider_applications for each row execute function imaging_private.approval_guard();
commit;
