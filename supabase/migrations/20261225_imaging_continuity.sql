-- Extend the deployed imaging workflow without rewriting existing bookings.
begin;

-- Front desk reservations use the same policy snapshot as patient checkouts.
create function imaging_private.capture_booking_terms() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.patient_id is null and new.policy='{}'::jsonb then
   select policy into new.policy from public.imaging_centers where clinic_id=new.clinic_id;
 end if;
 return new;
end $$;
create trigger imaging_booking_terms before insert on public.imaging_appointments
for each row execute function imaging_private.capture_booking_terms();

-- Retain the booked duration, price and location even if the catalog has changed.
-- Only the current booking can be excluded when counting capacity.
create function public.imaging_change_slots(booking_id uuid, scan_day date)
returns table(starts_at timestamptz) language sql stable security definer set search_path='' as $$
 with visit as (
  select a.*,coalesce(i.locations->a.location->'hours',i.hours)->(extract(isodow from scan_day)::int::text) h,
   coalesce((i.locations->a.location->>'buffer')::int,0) buffer
  from public.imaging_appointments a join public.imaging_centers i using(clinic_id)
  join public.imaging_orders o on o.appointment_id=a.id
  where a.id=booking_id and o.status in ('New','Accepted') and a.status in ('Confirmed','Rescheduled')
   and now()<a.starts_at-make_interval(hours=>coalesce((a.policy->>'cutoff_hours')::int,0))
   and ((a.patient_id=auth.uid() and exists(select from public.profiles where id=auth.uid() and status='active'))
    or (public.imaging_role(a.clinic_id) in ('Provider Owner','Front Desk') and public.imaging_scope(a.clinic_id,a.location,a.id)))
 )
 select t from visit v cross join lateral generate_series(
   (scan_day+(v.h->>'open')::time) at time zone 'Africa/Lagos',
   (scan_day+(v.h->>'close')::time) at time zone 'Africa/Lagos',
   make_interval(mins=>greatest(1,v.duration+v.buffer))) t
 where t<>v.starts_at and imaging_private.available(v.clinic_id,v.location,t,v.duration,v.id)
 order by t
$$;

create function public.change_my_imaging_scan(booking_id uuid, current_code text, reason text,
  decision text, new_slot timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.imaging_appointments; cid bigint;
begin
 if auth.uid() is null or not exists(select from public.profiles where id=auth.uid() and status='active') then
  raise exception 'Active account required';
 end if;
 if coalesce(length(btrim(reason)),0) not between 1 and 500 then raise exception 'Enter a reason for the change'; end if;
 select clinic_id into cid from public.imaging_appointments where id=booking_id and patient_id=auth.uid();
 if cid is null then raise exception 'Booking unavailable'; end if;
 perform 1 from public.imaging_centers where clinic_id=cid for update;
 select * into a from public.imaging_appointments where id=booking_id and patient_id=auth.uid() and clinic_id=cid for update;
 if not found or current_code is distinct from a.code or a.status not in ('Confirmed','Rescheduled') then
  raise exception 'Refresh your booking before making changes';
 end if;
 if now()>=a.starts_at-make_interval(hours=>coalesce((a.policy->>'cutoff_hours')::int,0)) then
  raise exception 'The booking change deadline has passed';
 end if;
 perform 1 from public.imaging_orders where appointment_id=a.id and status in ('New','Accepted') for update;
 if not found then raise exception 'This scan cannot be changed'; end if;
 if decision='cancel' and new_slot is null then
   update public.imaging_orders set status='Cancelled' where appointment_id=a.id;
   update public.imaging_appointments set status='Cancelled',cancellation_reason=btrim(reason) where id=a.id;
 elsif decision='reschedule' and new_slot is not null then
   if not exists(select from public.imaging_change_slots(a.id,(new_slot at time zone 'Africa/Lagos')::date)
                  where starts_at=new_slot) then raise exception 'Choose another available time'; end if;
   update public.imaging_appointments set starts_at=new_slot, status='Rescheduled',
     change_reason=btrim(reason),code=upper(left(gen_random_uuid()::text,6)),intent='Unknown',
     checked_at=null,checked_by=null where id=a.id;
 else raise exception 'Choose a valid booking change';
 end if;
end $$;

revoke all on function public.imaging_change_slots(uuid,date),public.change_my_imaging_scan(uuid,text,text,text,timestamptz) from public,anon;
grant execute on function public.imaging_change_slots(uuid,date),public.change_my_imaging_scan(uuid,text,text,text,timestamptz) to authenticated;

-- Attribute only bookings that match an active campaign at reservation time.
alter table public.imaging_checkouts add column promotion_id uuid references imaging_private.promotions;
create function imaging_private.attribute_promotion() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.source='promoted' then
  select p.id into new.promotion_id from imaging_private.promotions p
    join public.clinics c on c.id=p.clinic_id
    join public.imaging_services s on s.clinic_id=c.id and s.id=new.service_id
    where c.id=new.clinic_id and s.category=p.category
    and (now() at time zone 'Africa/Lagos')::date between p.starts and p.ends
    and position(lower(p.district) in lower(c.address))>0
    order by p.starts desc,p.id limit 1;
  if new.promotion_id is null then new.source:='directory'; end if;
 end if;
 return new;
end $$;
create trigger imaging_source before insert on public.imaging_checkouts
for each row execute function imaging_private.attribute_promotion();

-- Only the authenticated report function accesses referral metadata or file bytes.
-- The private results bucket already accepts ciphertext and denies browser access.
create table imaging_private.referrals(
 appointment_id uuid primary key references public.imaging_appointments,
 patient uuid not null references public.profiles, path text unique not null,
 media_type text not null check(media_type in ('image/jpeg','image/png','application/pdf')),
 iv text not null, digest text not null, created_at timestamptz not null default now(),
 confirmed_by uuid references public.profiles, confirmed_at timestamptz,
 check((confirmed_by is null)=(confirmed_at is null))
);
revoke all on imaging_private.referrals from public,anon,authenticated;

-- Two officers must review an imported center or renew an existing licence.
-- A pending renewal never replaces the approved details until the second decision.
create table imaging_private.licence_reviews(
 id uuid primary key default gen_random_uuid(),
 clinic_id bigint not null references public.imaging_centers,
 licence text not null, regulator text not null, expiry date not null,
 proposed_by uuid not null references public.profiles, proposed_at timestamptz not null default now(),
 reason text not null, reviewed_by uuid references public.profiles,
 reviewed_at timestamptz, approved boolean, decision_reason text,
 check(proposed_by is distinct from reviewed_by)
);
create unique index imaging_licence_pending on imaging_private.licence_reviews(clinic_id) where reviewed_at is null;
revoke all on imaging_private.licence_reviews from public,anon,authenticated;

-- Check the live relationship twice, before reading Storage and before returning a download.
create function imaging_private.can_read_share(link uuid, scan uuid, recipient uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(
   select from imaging_private.shares s
    join public.imaging_orders o on o.id=s.order_id and o.report_version=s.version
    join public.imaging_appointments visit on visit.id=o.appointment_id and visit.patient_id=s.patient
    join imaging_private.reports r on r.order_id=o.id and r.version=o.report_version
    join public.profiles p on p.id=s.provider and p.status='active'
    where s.id=link and s.order_id=scan and s.provider=recipient and o.status='Completed'
      and r.released_at is not null and r.revoked_at is null and s.revoked_at is null
      and s.expires_at>now() and exists(
       select from public.imaging_appointments a join public.clinics c on c.id=a.clinic_id
       where a.patient_id=s.patient and c.owner_id=s.provider and a.status not in ('Cancelled','No-show')
      )
 )
$$;
revoke all on function imaging_private.can_read_share(uuid,uuid,uuid) from public,anon,authenticated;

-- Per-version history remains separate from deduplicated patient notifications.
create function imaging_private.record_report_version() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into imaging_private.audit(clinic_id,actor,action,entity)
 select clinic_id, coalesce(auth.uid(),new.uploader),
   case when tg_op='INSERT' then 'report_uploaded' else 'report_released' end,
   new.order_id||'/'||new.version from public.imaging_orders where id=new.order_id;
 return new;
end $$;
create trigger imaging_report_created after insert on imaging_private.reports
for each row execute function imaging_private.record_report_version();
create trigger imaging_report_released after update of released_at on imaging_private.reports
for each row when (old.released_at is null and new.released_at is not null)
execute function imaging_private.record_report_version();
commit;
