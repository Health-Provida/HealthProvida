-- Patient access to the shared imaging calendar. Holds are separate from clinical orders.
begin;

create table public.imaging_checkouts (
  reference text primary key default 'IMG-' || gen_random_uuid()::text,
  patient_id uuid not null references public.profiles,
  patient text not null check (length(trim(patient)) between 1 and 150),
  clinic_id bigint not null, service_id uuid not null,
  foreign key (clinic_id,service_id) references public.imaging_services(clinic_id,id),
  service text not null, location text not null, duration integer not null, turnaround text not null,
  starts_at timestamptz not null, amount_kobo bigint not null check(amount_kobo>0),
  expires_at timestamptz not null, access_code text,
  state text not null default 'pending' check(state in ('pending','completed','failed','review')),
  appointment_id uuid unique references public.imaging_appointments
);
alter table public.imaging_checkouts enable row level security;
revoke all on public.imaging_checkouts from public,anon,authenticated;
grant select,update(access_code) on public.imaging_checkouts to service_role;
create index imaging_holds on public.imaging_checkouts(service_id,starts_at) where state='pending';
create index imaging_patient_checkouts on public.imaging_checkouts(patient_id,starts_at desc);

create function public.imaging_directory()
returns table (service_id uuid, center_name text, address text, service text, category text,
               location text, price numeric, duration integer, turnaround text)
language sql stable security definer set search_path='' as $$
  select s.id,c.practitioner_name,c.address,s.name,s.category,s.location,s.price,s.duration,s.turnaround
  from public.imaging_services s join public.imaging_centers i using(clinic_id)
  join public.clinics c on c.id=i.clinic_id
  where c.is_active and not i.paused and s.active and s.confirmed
  order by c.practitioner_name,s.name,s.id
$$;

-- The same slot calculation drives public availability and server-side validation.
create function public.imaging_slots(service_key uuid, scan_day date)
returns table (starts_at timestamptz)
language sql stable security definer set search_path='' as $$
  with settings as (
    select s.*,i.hours->(extract(isodow from scan_day)::int::text) as hours
    from public.imaging_services s join public.imaging_centers i using(clinic_id)
    join public.clinics c on c.id=i.clinic_id
    where s.id=service_key and c.is_active and not i.paused and s.active and s.confirmed
      and not exists(select from public.imaging_blockouts b where b.clinic_id=s.clinic_id and b.day=scan_day)
  )
  select slot from settings s cross join lateral generate_series(
    (scan_day+(s.hours->>'open')::time) at time zone 'Africa/Lagos',
    ((scan_day+(s.hours->>'close')::time) at time zone 'Africa/Lagos') - make_interval(mins=>s.duration),
    make_interval(mins=>s.duration)) slot
  where slot>now() and not exists (
    select from public.imaging_appointments a where a.service_id=s.id
      and a.status not in ('Cancelled','No-show')
      and a.starts_at<slot+make_interval(mins=>s.duration) and a.starts_at+make_interval(mins=>a.duration)>slot
  ) and not exists (
    select from public.imaging_checkouts h where h.service_id=s.id and h.state='pending' and h.expires_at>now()
      and h.starts_at<slot+make_interval(mins=>s.duration) and h.starts_at+make_interval(mins=>h.duration)>slot
  ) order by slot
$$;

-- imaging_book already locks the centre before inserting or rescheduling.
create function public.imaging_protect_hold() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.imaging_checkouts h where h.service_id=new.service_id
    and h.state='pending' and h.expires_at>now()
    and h.starts_at<new.starts_at+make_interval(mins=>new.duration)
    and h.starts_at+make_interval(mins=>h.duration)>new.starts_at)
    then raise exception 'That scan slot is held for payment'; end if;
  return new;
end $$;
create trigger imaging_hold_guard before insert or update of starts_at on public.imaging_appointments
  for each row execute function public.imaging_protect_hold();

create function public.begin_imaging_checkout(patient_key uuid, patient_name text, service_key uuid,
  slot timestamptz, expected_kobo bigint)
returns public.imaging_checkouts language plpgsql security definer set search_path='' as $$
declare s public.imaging_services; h public.imaging_checkouts;
begin
  if not exists(select from public.profiles where id=patient_key and status='active')
    then raise exception 'Active account required'; end if;
  perform 1 from public.imaging_centers where clinic_id=(
    select clinic_id from public.imaging_services where id=service_key) for update;
  select * into strict s from public.imaging_services where id=service_key for share;
  select * into h from public.imaging_checkouts where patient_id=patient_key and service_id=service_key
    and starts_at=slot and state='pending' and expires_at>now() for update;
  if found and h.amount_kobo=expected_kobo then return h; end if;
  if expected_kobo is distinct from (s.price*100)::bigint or
    not exists(select from public.imaging_slots(service_key,(slot at time zone 'Africa/Lagos')::date) where starts_at=slot)
    then raise exception 'Scan or price unavailable'; end if;
  insert into public.imaging_checkouts(patient_id,patient,clinic_id,service_id,service,location,duration,
    turnaround,starts_at,amount_kobo,expires_at)
  values(patient_key,trim(patient_name),s.clinic_id,s.id,s.name,s.location,s.duration,s.turnaround,slot,
    expected_kobo,least(now()+interval '20 minutes',slot)) returning * into h;
  return h;
end $$;

create function public.settle_imaging_checkout(ref text, paid_amount bigint, paid_currency text, succeeded boolean)
returns public.imaging_checkouts language plpgsql security definer set search_path='' as $$
declare h public.imaging_checkouts; booking uuid;
begin
  perform 1 from public.imaging_centers where clinic_id=(
    select clinic_id from public.imaging_checkouts where reference=ref) for update;
  select * into strict h from public.imaging_checkouts where reference=ref for update;
  if h.state in ('completed','review') then return h; end if;
  if succeeded is not true then
    update public.imaging_checkouts set state='failed' where reference=ref returning * into h;
    return h;
  end if;
  if h.state<>'pending' or h.expires_at<=now() or paid_amount is distinct from h.amount_kobo
    or paid_currency is distinct from 'NGN' then
    update public.imaging_checkouts set state='review' where reference=ref returning * into h;
    return h;
  end if;
  update public.imaging_checkouts set state='completed' where reference=ref;
  insert into public.imaging_appointments(clinic_id,service_id,patient_id,patient,service,location,price,
    duration,turnaround,starts_at,payment)
  values(h.clinic_id,h.service_id,h.patient_id,h.patient,h.service,h.location,h.amount_kobo/100.0,
    h.duration,h.turnaround,h.starts_at,'Paid') returning id into booking;
  insert into public.imaging_orders(clinic_id,appointment_id) values(h.clinic_id,booking);
  insert into public.imaging_transactions(clinic_id,appointment_id,amount,status,reference)
    values(h.clinic_id,booking,h.amount_kobo/100.0,'Paid',ref);
  update public.imaging_checkouts set appointment_id=booking where reference=ref returning * into h;
  return h;
end $$;

create function public.my_imaging_scans()
returns table (reference text, state text, service_id uuid, patient text, center_name text, address text,
  service text, location text, price numeric, starts_at timestamptz, turnaround text, expires_at timestamptz,
  code text, booking_status text, order_status text, payment text, result_path text)
language sql stable security definer set search_path='' as $$
  select h.reference,h.state,h.service_id,h.patient,c.practitioner_name,c.address,h.service,h.location,
    h.amount_kobo/100.0,coalesce(a.starts_at,h.starts_at),h.turnaround,h.expires_at,
    a.code,a.status,o.status,t.status,case when o.status='Completed' then o.result_path end
  from public.imaging_checkouts h join public.clinics c on c.id=h.clinic_id
  join public.profiles p on p.id=h.patient_id and p.status='active'
  left join public.imaging_appointments a on a.id=h.appointment_id and a.patient_id=p.id
  left join public.imaging_orders o on o.appointment_id=a.id
  left join public.imaging_transactions t on t.reference=h.reference
  where h.patient_id=auth.uid() and (h.state in ('completed','review') or (h.state='pending' and h.expires_at>now()))
  order by coalesce(a.starts_at,h.starts_at) desc
$$;

create policy imaging_patient_report on storage.objects for select to authenticated using (
  bucket_id='imaging-results' and exists(select from public.my_imaging_scans() s where s.result_path=name)
);

revoke all on function public.imaging_directory(), public.imaging_slots(uuid,date),
  public.my_imaging_scans(), public.imaging_protect_hold(),
  public.begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint),
  public.settle_imaging_checkout(text,bigint,text,boolean) from public,anon,authenticated;
grant execute on function public.imaging_directory(), public.imaging_slots(uuid,date) to anon,authenticated;
grant execute on function public.my_imaging_scans() to authenticated;
grant execute on function public.begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint),
  public.settle_imaging_checkout(text,bigint,text,boolean) to service_role;
commit;
