-- Opt in one existing clinic per centre. No existing accounts are enrolled automatically.
begin;

create table public.imaging_centers (
  clinic_id bigint primary key references public.clinics(id),
  paused boolean not null default false,
  hours jsonb not null default '{}',
  confirmed_at timestamptz,
  check (jsonb_typeof(hours) = 'object')
);

create table public.imaging_staff (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  user_id uuid not null references public.profiles,
  name text not null,
  role text not null check (role in ('Front Desk','Imaging Staff')),
  active boolean not null default true,
  unique (clinic_id,user_id)
);

create function public.imaging_role(center_id bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case when c.owner_id=auth.uid() then 'Provider Owner' else s.role end
  from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
  join public.profiles p on p.id=auth.uid() and p.status='active'
  left join public.imaging_staff s on s.clinic_id=c.id and s.user_id=p.id and s.active
  where i.clinic_id=center_id and c.is_active
$$;

create function public.imaging_add_staff(center_id bigint, account_email text, staff_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare account uuid;
begin
  if public.imaging_role(center_id) is distinct from 'Provider Owner' then raise exception 'Owner access required'; end if;
  select id into strict account from auth.users where lower(email)=lower(trim(account_email)) and email_confirmed_at is not null;
  if account=auth.uid() then raise exception 'This account is already the owner'; end if;
  insert into public.imaging_staff(clinic_id,user_id,name,role)
    select center_id,id,coalesce(nullif(full_name,''),account_email),staff_role from public.profiles where id=account and status='active'
    on conflict (clinic_id,user_id) do update set role=excluded.role,active=true;
  if not found then raise no_data_found; end if;
exception when no_data_found then raise exception 'An active account with a verified email is required';
end $$;

create table public.imaging_services (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  name text not null check (trim(name)<>''),
  category text not null check (trim(category)<>''),
  location text not null check (trim(location)<>''),
  price numeric(12,2) not null check (price>0),
  duration integer not null check (duration between 1 and 720),
  turnaround text not null check (trim(turnaround)<>''),
  active boolean not null default true,
  confirmed boolean not null default false,
  unique(clinic_id,location,name), unique(clinic_id,id)
);

create table public.imaging_blockouts (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  day date not null, reason text not null check (trim(reason)<>''),
  unique(clinic_id,day)
);

-- Store the quoted service details so later catalogue edits do not rewrite booking history.
create table public.imaging_appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  service_id uuid not null,
  patient_id uuid references public.profiles,
  patient text not null check (trim(patient)<>''),
  code text not null default upper(left(gen_random_uuid()::text,6)),
  service text not null, location text not null, price numeric(12,2) not null,
  duration integer not null, turnaround text not null,
  starts_at timestamptz not null,
  payment text not null default 'Pay at facility',
  hmo text not null default '—',
  status text not null default 'Confirmed' check (status in ('Confirmed','Checked in','Attended','Rescheduled','Cancelled','No-show')),
  cancellation_reason text,
  foreign key (clinic_id,service_id) references public.imaging_services(clinic_id,id),
  unique(clinic_id,id), unique(clinic_id,code)
);
create index imaging_calendar on public.imaging_appointments(clinic_id,starts_at);

create table public.imaging_orders (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  appointment_id uuid not null unique,
  status text not null default 'New' check (status in ('New','Accepted','Scan performed','Processing','Result ready','Completed','Cancelled')),
  result_path text unique,
  created_at timestamptz not null default now(),
  foreign key (clinic_id,appointment_id) references public.imaging_appointments(clinic_id,id)
);
create index imaging_orders_center on public.imaging_orders(clinic_id,created_at);

create table public.imaging_transactions (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  appointment_id uuid not null,
  amount numeric(12,2) not null check(amount>0),
  status text not null check(status in ('Paid','Settled','Refund pending','Refunded','Failed','Held')),
  reference text not null unique,
  created_at timestamptz not null default now(),
  foreign key (clinic_id,appointment_id) references public.imaging_appointments(clinic_id,id)
);

create table public.imaging_documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  label text not null check(trim(label)<>''),
  path text not null unique,
  status text not null default 'Submitted' check (status in ('Submitted','Verified','More information needed','Rejected')),
  created_at timestamptz not null default now()
);
create table public.imaging_replies (
  review_id bigint primary key references public.reviews on delete cascade,
  clinic_id bigint not null references public.imaging_centers,
  reply text not null check(trim(reply)<>''),
  created_at timestamptz not null default now()
);
create table public.imaging_tickets (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  user_id uuid not null default auth.uid() references public.profiles,
  category text not null, subject text not null check(trim(subject)<>''),
  description text not null check(trim(description)<>''),
  status text not null default 'Open',
  created_at timestamptz not null default now()
);
create table public.imaging_notices (
  id uuid primary key default gen_random_uuid(),
  clinic_id bigint not null references public.imaging_centers,
  user_id uuid not null references public.profiles,
  title text not null, detail text not null, view text not null,
  unread boolean not null default true,
  created_at timestamptz not null default now()
);
create index imaging_inbox on public.imaging_notices(user_id,clinic_id,created_at);

-- Serialize schedule changes by centre. Keep the booking and its order in one transaction.
create function public.imaging_book(center_id bigint, service_key uuid, patient_name text, slot timestamptz, booking_id uuid default null)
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
  local_end:=local_start + make_interval(mins=>booking.duration);
  hours:=center.hours->(extract(isodow from local_start)::int::text);
  if hours->>'open' is null or hours->>'close' is null or local_start::time < (hours->>'open')::time
     or local_end::time > (hours->>'close')::time or local_end::date<>local_start::date
     or exists(select from public.imaging_blockouts where clinic_id=center_id and day=local_start::date)
     then raise exception 'Outside operating hours or blocked date'; end if;
  if exists(select from public.imaging_appointments a where a.clinic_id=center_id and a.service_id=booking.service_id
    and a.id is distinct from booking_id and a.status not in ('Cancelled','No-show')
    and a.starts_at < slot + make_interval(mins=>booking.duration) and a.starts_at + make_interval(mins=>a.duration)>slot)
    then raise exception 'That scan slot is already booked'; end if;
  if booking_id is null then
    insert into public.imaging_appointments(clinic_id,service_id,patient,service,location,price,duration,turnaround,starts_at)
      values(center_id,svc.id,trim(patient_name),svc.name,svc.location,svc.price,svc.duration,svc.turnaround,slot) returning id into booking_id;
    insert into public.imaging_orders(clinic_id,appointment_id) values(center_id,booking_id);
  else
    update public.imaging_appointments set starts_at=slot,status='Rescheduled' where id=booking_id;
  end if;
  return booking_id;
end $$;

create function public.imaging_attendance(booking_id uuid, next_status text, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.imaging_appointments;
begin
  select * into strict a from public.imaging_appointments where id=booking_id for update;
  if coalesce(public.imaging_role(a.clinic_id),'') not in ('Provider Owner','Front Desk') then raise exception 'Booking access required'; end if;
  if a.status not in ('Confirmed','Rescheduled','Checked in') then raise exception 'This booking is closed'; end if;
  case next_status
    when 'Checked in' then
      if a.status='Checked in' or (a.starts_at at time zone 'Africa/Lagos')::date<>(now() at time zone 'Africa/Lagos')::date then raise exception 'Check in on the scheduled day only'; end if;
    when 'Attended','No-show' then
      if now()-a.starts_at not between interval '15 minutes' and interval '48 hours' then raise exception 'Outside attendance window'; end if;
    when 'Cancelled' then
      if coalesce(trim(reason),'')='' then raise exception 'Cancellation reason required'; end if;
    else raise exception 'Invalid booking action';
  end case;
  if next_status in ('Cancelled','No-show') then
    update public.imaging_orders set status='Cancelled' where appointment_id=a.id and status in ('New','Accepted');
    if not found then raise exception 'Cannot cancel after a scan'; end if;
  end if;
  update public.imaging_appointments set status=next_status,cancellation_reason=case when next_status='Cancelled' then trim(reason) end where id=a.id;
end $$;

create function public.imaging_advance(order_key uuid, next_status text, report text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.imaging_orders; a public.imaging_appointments;
begin
  select * into strict a from public.imaging_appointments where id=(select appointment_id from public.imaging_orders where id=order_key) for update;
  if coalesce(public.imaging_role(a.clinic_id),'') not in ('Provider Owner','Imaging Staff') then raise exception 'Imaging access required'; end if;
  select * into strict o from public.imaging_orders where id=order_key for update;
  if next_status is null or next_status is distinct from (case o.status
    when 'New' then 'Accepted' when 'Accepted' then 'Scan performed'
    when 'Scan performed' then 'Processing' when 'Processing' then 'Result ready'
    when 'Result ready' then 'Completed' end) then raise exception 'Invalid order transition'; end if;
  if next_status='Scan performed' and a.status not in ('Checked in','Attended') then raise exception 'Check in the patient first'; end if;
  if next_status='Result ready' then
    if report is null or split_part(report,'/',1)<>o.clinic_id::text or split_part(report,'/',2)<>o.id::text
       or not exists(select from storage.objects where bucket_id='imaging-results' and name=report and owner_id=auth.uid()::text)
       then raise exception 'Upload the report for this order first'; end if;
  elsif report is not null then raise exception 'Unexpected report'; end if;
  update public.imaging_orders set status=next_status,result_path=coalesce(report,result_path) where id=order_key;
end $$;

create function public.imaging_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare orders boolean:=tg_table_name='imaging_orders';
begin
  insert into public.imaging_notices(clinic_id,user_id,title,detail,view)
  select new.clinic_id,u.id,case when orders then 'Imaging order' else 'Appointment' end,
     left(new.id::text,8)||' · '||new.status,case when orders then 'orders' else 'appointments' end
  from (select owner_id as id from public.clinics where id=new.clinic_id
        union select user_id from public.imaging_staff where clinic_id=new.clinic_id and active
        and role=case when orders then 'Imaging Staff' else 'Front Desk' end) u
  where u.id is not null;
  return new;
end $$;
create trigger imaging_booking_notice after insert or update of status on public.imaging_appointments for each row execute function public.imaging_notify();
create trigger imaging_order_notice after insert or update of status on public.imaging_orders for each row execute function public.imaging_notify();


-- Route new support requests to the existing admin inbox.
create function public.imaging_support_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.contact_messages(sender_name,sender_email,sender_type,subject,message)
  select p.full_name,p.email,'provider','[Imaging · '||new.category||'] '||new.subject,
         'Centre '||new.clinic_id||' / Ticket '||new.id||chr(10)||new.description
    from public.profiles p where p.id=new.user_id;
  return new;
end $$;
revoke all on function public.imaging_support_message() from public,anon,authenticated;
create trigger imaging_support_inbox after insert on public.imaging_tickets for each row execute function public.imaging_support_message();

-- The portal can read scoped rows. Sensitive writes use the checked functions above.
do $$
declare t text;
begin
  foreach t in array array['imaging_centers','imaging_staff','imaging_services','imaging_blockouts','imaging_appointments',
    'imaging_orders','imaging_transactions','imaging_documents','imaging_replies','imaging_tickets','imaging_notices']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
revoke all on function public.imaging_role(bigint), public.imaging_book(bigint,uuid,text,timestamptz,uuid),
  public.imaging_attendance(uuid,text,text), public.imaging_advance(uuid,text,text), public.imaging_add_staff(bigint,text,text),
  public.imaging_notify() from public,anon,authenticated;
grant execute on function public.imaging_role(bigint), public.imaging_book(bigint,uuid,text,timestamptz,uuid),
  public.imaging_attendance(uuid,text,text), public.imaging_advance(uuid,text,text), public.imaging_add_staff(bigint,text,text) to authenticated;

create policy center_member on public.imaging_centers for select to authenticated using (public.imaging_role(clinic_id) is not null);
create policy center_settings on public.imaging_centers for update to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
grant update(paused,hours,confirmed_at) on public.imaging_centers to authenticated;
create policy center_team on public.imaging_staff for all to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
grant update(active) on public.imaging_staff to authenticated;
create policy center_catalog on public.imaging_services for select to authenticated using (public.imaging_role(clinic_id) is not null);
create policy manage_catalog on public.imaging_services for all to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
grant insert,update(name,category,location,price,duration,turnaround,active,confirmed) on public.imaging_services to authenticated;
create policy center_calendar on public.imaging_blockouts for select to authenticated using (public.imaging_role(clinic_id) is not null);
create policy manage_calendar on public.imaging_blockouts for all to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
grant insert,delete on public.imaging_blockouts to authenticated;
create policy center_bookings on public.imaging_appointments for select to authenticated using (public.imaging_role(clinic_id) is not null);
create policy center_orders on public.imaging_orders for select to authenticated using (public.imaging_role(clinic_id) in ('Provider Owner','Imaging Staff'));
create policy center_payments on public.imaging_transactions for select to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
create policy center_documents on public.imaging_documents for select to authenticated using (public.imaging_role(clinic_id)='Provider Owner');
create policy submit_document on public.imaging_documents for insert to authenticated with check (
  public.imaging_role(clinic_id)='Provider Owner' and split_part(path,'/',1)=clinic_id::text
  and exists(select from storage.objects obj where obj.bucket_id='imaging-verification' and obj.name=path and obj.owner_id=auth.uid()::text)
);
grant insert(clinic_id,label,path) on public.imaging_documents to authenticated;
create policy center_replies on public.imaging_replies for all to authenticated using (public.imaging_role(clinic_id)='Provider Owner')
  with check(public.imaging_role(clinic_id)='Provider Owner' and exists(select from public.reviews r where r.id=review_id and r.clinic_id=imaging_replies.clinic_id));
grant insert(clinic_id,review_id,reply),update(reply) on public.imaging_replies to authenticated;
create policy center_help on public.imaging_tickets for select to authenticated using (
  public.imaging_role(clinic_id)='Provider Owner' or (user_id=auth.uid() and public.imaging_role(clinic_id) is not null));
create policy request_help on public.imaging_tickets for insert to authenticated with check(user_id=auth.uid() and public.imaging_role(clinic_id) is not null);
grant insert(clinic_id,category,subject,description) on public.imaging_tickets to authenticated;
create policy center_inbox on public.imaging_notices for all to authenticated using(user_id=auth.uid() and public.imaging_role(clinic_id) is not null);
grant update(unread) on public.imaging_notices to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('imaging-results','imaging-results',false,10485760,array['application/pdf']),
         ('imaging-verification','imaging-verification',false,10485760,array['application/pdf']);
create policy imaging_upload on storage.objects for insert to authenticated with check (
  (bucket_id='imaging-results' and name ~ '^[0-9]+/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
   and exists(select from public.imaging_orders o where o.clinic_id::text=split_part(name,'/',1)
     and o.id::text=split_part(name,'/',2) and o.status='Processing'))
  or (bucket_id='imaging-verification' and name ~ '^[0-9]+/[0-9a-f-]{36}\.pdf$'
    and exists(select from public.imaging_centers i where i.clinic_id::text=split_part(name,'/',1)
      and public.imaging_role(i.clinic_id)='Provider Owner'))
);
create policy imaging_download on storage.objects for select to authenticated using (
  (bucket_id='imaging-results' and exists(select from public.imaging_orders o where o.result_path=name))
  or (bucket_id='imaging-verification' and exists(select from public.imaging_centers i
    where i.clinic_id::text=split_part(name,'/',1) and public.imaging_role(i.clinic_id)='Provider Owner'))
);
commit;
