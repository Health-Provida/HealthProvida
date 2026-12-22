-- Existing services keep their live calendars. Requests never create unpaid clinical orders.
begin;
alter table public.imaging_services add column booking_mode text not null default 'instant'
  check (booking_mode in ('instant','request'));
grant update(booking_mode) on public.imaging_services to authenticated;

-- Freeze both deadlines when submitted. A later calendar edit cannot restart the clock.
create function imaging_private.reply_deadline(hours jsonb, submitted timestamptz, minutes int)
returns timestamptz language plpgsql stable set search_path='' as $$
declare
  local_day date := (submitted at time zone 'Africa/Lagos')::date;
  remaining interval := make_interval(mins=>minutes);
  period jsonb;
  opens timestamptz;
  closes timestamptz;
begin
  for offset_days in 0..14 loop
    period := hours->(extract(isodow from local_day)::int::text);
    if period->>'open' is not null and period->>'close' is not null then
      opens := greatest(submitted,(local_day+(period->>'open')::time) at time zone 'Africa/Lagos');
      closes := (local_day+(period->>'close')::time) at time zone 'Africa/Lagos';
      if closes>opens then
        if closes-opens>=remaining then return opens+remaining; end if;
        remaining := remaining-(closes-opens);
      end if;
    end if;
    local_day := local_day+1;
  end loop;
  return null;
end $$;

create or replace function public.imaging_slots(service_key uuid,scan_day date)
returns table(starts_at timestamptz,ends_at timestamptz,schedule jsonb,slot_resource jsonb)
language sql stable security definer set search_path='' as $$
 with settings as (
 select s.*,coalesce(i.locations->s.location->'hours',i.hours)->(extract(isodow from scan_day)::int::text) h,
 coalesce((i.locations->s.location->>'buffer')::int,0) buffer
 from public.imaging_services s join public.imaging_centers i using(clinic_id)
 where s.id=service_key and s.active and s.confirmed and s.booking_mode='instant'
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
 accessibility text,next_available timestamptz,fee numeric,promotion jsonb,booking_mode text,reply_by timestamptz)
language sql stable security definer set search_path='' as $$
 select s.id,c.practitioner_name,c.address,s.name,s.category,s.location,s.price,s.duration,s.turnaround,i.clinic_id,
 i.paused,i.licence,i.regulator,i.verified_at,coalesce(i.locations->s.location->'hours',i.hours),i.plans,
 (select round(avg((r.ratings->>'Overall')::numeric),1) from imaging_private.feedback r where r.clinic_id=i.clinic_id),
 s.price_type,s.updated_at,k.synonyms,case when k.approved_by is not null then k.preparation end,s.accessibility,
 case when s.booking_mode='instant' then (select starts_at from generate_series(0,30) d cross join lateral public.imaging_slots(s.id,(now() at time zone 'Africa/Lagos')::date+d) limit 1) end,
 coalesce((i.policy->>'fee_kobo')::numeric,0)/100,
 (select to_jsonb(p) from imaging_private.promotions p where p.clinic_id=i.clinic_id and p.category=s.category
 and (now() at time zone 'Africa/Lagos')::date between p.starts and p.ends and position(lower(p.district) in lower(c.address))>0 order by p.starts desc limit 1),
 s.booking_mode,case when s.booking_mode='request' then
   imaging_private.reply_deadline(coalesce(i.locations->s.location->'hours',i.hours),now(),120) end
 from public.imaging_services s join public.imaging_centers i using(clinic_id)
 join public.clinics c on c.id=i.clinic_id left join public.imaging_catalog k on k.code=s.catalog_code
 where c.is_active and i.lifecycle='Verified' and i.expires_at>now() and s.active and s.confirmed
 order by c.practitioner_name,s.name,s.id
$$;
revoke all on function imaging_directory(),imaging_slots(uuid,date) from public;
grant execute on function imaging_directory(),imaging_slots(uuid,date) to anon,authenticated;


create table imaging_private.scan_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles,
  patient text not null check (length(patient) between 1 and 150),
  clinic_id bigint not null,
  service_id uuid not null,
  foreign key (clinic_id,service_id) references public.imaging_services(clinic_id,id),
  service text not null, location text not null, duration int not null,
  price numeric not null, fee numeric not null,
  scan_day date not null,
  preferred text not null check(preferred in ('Morning','Afternoon','Evening')),
  alternative text check(alternative in ('Morning','Afternoon','Evening') and alternative<>preferred),
  created_at timestamptz not null default now(),
  escalate_at timestamptz not null, reply_by timestamptz not null,
  escalated_at timestamptz, followed_up_by uuid, followed_up_at timestamptz,
  status text not null default 'Requested' check(status in
    ('Requested','Proposed','Accepted','Declined','Expired','Withdrawn','Booked','Review')),
  starts_at timestamptz, reason text, responded_at timestamptz,
  checkout_ref text unique references public.imaging_checkouts(reference),
  source text not null
);
revoke all on imaging_private.scan_requests from public,anon,authenticated;
create index scan_request_inbox on imaging_private.scan_requests(clinic_id,status,reply_by);
create index scan_request_patient on imaging_private.scan_requests(patient_id,created_at desc);
create index scan_request_due on imaging_private.scan_requests(escalate_at) where status='Requested';
create unique index scan_request_open on imaging_private.scan_requests(patient_id,service_id,scan_day)
  where status in ('Requested','Proposed','Accepted');

-- Notices contain no patient, modality, result or referral details.
create function imaging_private.scan_request_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  event_name text;
  staff_kind text;
  identifier text := 'scan-request/'||new.id||'/';
begin
  if tg_op='INSERT' then
    event_name:='request_started';
    staff_kind:='New booking request';
  elsif new.status is distinct from old.status then
    event_name:=case when new.status='Expired' then 'request_expired'
      when old.status='Requested' and new.status in ('Accepted','Proposed','Declined') then 'request_responded'
      else 'request_'||lower(new.status) end;
    update imaging_private.jobs set cancelled=true where key like identifier||'%' and sent is null;
    if new.status='Withdrawn' or (old.status='Proposed' and new.status='Accepted') then
      staff_kind:='Booking request updated';
    end if;
  elsif new.escalated_at is distinct from old.escalated_at then
    event_name:='request_escalated';
    staff_kind:='Booking request overdue';
  elsif new.followed_up_at is distinct from old.followed_up_at then
    event_name:='request_followed_up';
    staff_kind:='Booking request reminder';
  else
    return new;
  end if;

  insert into imaging_private.audit(clinic_id,actor,action,entity,reason)
    values(new.clinic_id,auth.uid(),event_name,new.id::text,new.status);
  insert into imaging_private.events(clinic_id,event,subject,source)
    values(new.clinic_id,event_name,new.id,new.source) on conflict do nothing;
  if staff_kind is not null then
    insert into imaging_private.jobs(key,clinic_id,recipient,kind)
      select identifier||event_name||'/'||p.id,new.clinic_id,p.email,staff_kind
      from public.profiles p where p.status='active' and p.email is not null and p.id in (
        select c.owner_id from public.clinics c where c.id=new.clinic_id
        union select s.user_id from public.imaging_staff s where s.clinic_id=new.clinic_id
          and s.active and s.location=new.location and s.role='Front Desk'
      ) on conflict do nothing;
  end if;
  if (tg_op='INSERT' or new.status is distinct from old.status) and new.status not in ('Booked','Review') then
    insert into imaging_private.jobs(key,clinic_id,recipient,kind)
      select identifier||new.status,new.clinic_id,p.email,
        case new.status when 'Requested' then 'Request received' when 'Proposed' then 'New time proposed'
        when 'Accepted' then 'Time agreed - complete checkout' else 'Request '||lower(new.status) end
      from public.profiles p where p.id=new.patient_id and p.email is not null on conflict do nothing;
  end if;
  return new;
end $$;
create trigger scan_request_events after insert or update on imaging_private.scan_requests
for each row execute function imaging_private.scan_request_notice();

create function public.request_imaging_scan(service_key uuid, patient_name text, requested_day date,
  preferred_window text, alternative_window text, expected_kobo bigint, attribution text default 'directory')
returns uuid language plpgsql security definer set search_path='' as $$
declare
  s public.imaging_services;
  i public.imaging_centers;
  hours jsonb;
  due timestamptz;
  fee bigint;
  request_id uuid;
begin
  if not exists(select from public.profiles where id=auth.uid() and status='active') then
    raise exception 'Sign in before requesting a scan';
  end if;
  select * into strict i from public.imaging_centers where clinic_id=(
    select clinic_id from public.imaging_services where id=service_key) for update;
  select * into strict s from public.imaging_services where id=service_key for share;
  hours:=coalesce(i.locations->s.location->'hours',i.hours);
  due:=imaging_private.reply_deadline(hours,now(),120);
  fee:=coalesce((i.policy->>'fee_kobo')::bigint,0);
  if s.booking_mode<>'request' or not s.active or not s.confirmed or i.paused
    or i.lifecycle<>'Verified' or i.expires_at is null or i.expires_at<=now()
    or not exists(select from public.clinics where id=i.clinic_id and is_active)
    or expected_kobo is distinct from (s.price*100)::bigint+fee or due is null then
    raise exception 'Booking details changed. Refresh the scan listing.';
  end if;
  if requested_day is null or requested_day<(now() at time zone 'Africa/Lagos')::date
    or exists(select from public.imaging_blockouts b where b.clinic_id=i.clinic_id
      and b.location in ('',s.location) and b.day=requested_day) then
    raise exception 'Choose another scan date.';
  end if;
  if exists(select from imaging_private.scan_requests r where r.patient_id=auth.uid()
    and r.service_id=s.id and r.scan_day=requested_day and r.status in ('Requested','Proposed','Accepted')) then
    raise exception 'You already have a request for this date. Check My scans.';
  end if;
  insert into imaging_private.scan_requests(patient_id,patient,clinic_id,service_id,service,location,
    duration,price,fee,scan_day,preferred,alternative,escalate_at,reply_by,source)
  values(auth.uid(),trim(patient_name),s.clinic_id,s.id,s.name,s.location,s.duration,s.price,fee/100.0,
    requested_day,preferred_window,alternative_window,imaging_private.reply_deadline(hours,now(),60),due,
    case when attribution in ('link','button','qr','promoted') then attribution else 'directory' end)
  returning id into request_id;
  return request_id;
end $$;

-- No patient identifiers or test details are needed for support follow-up.
create function public.imaging_request_escalations() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',r.id,'center',c.practitioner_name,'location',r.location,
    'reply_by',r.reply_by,'followed_up_at',r.followed_up_at,'status',r.status)
  from imaging_private.scan_requests r join public.clinics c on c.id=r.clinic_id
  where public.has_admin_write() and r.escalated_at is not null and r.status in ('Requested','Expired')
  order by (r.status='Requested') desc,r.reply_by
$$;

create function public.follow_up_imaging_request(request_key uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if public.has_admin_write() is not true then raise exception 'Administrator required'; end if;
  update imaging_private.scan_requests set followed_up_at=now(),followed_up_by=auth.uid()
  where id=request_key and escalated_at is not null and status='Requested'
    and reply_by>now() and followed_up_at is null;
  if not found then raise exception 'Refresh the escalation list'; end if;
end $$;

-- A single private row represents the support task. A decision closes it automatically.
create function imaging_private.tick_requests() returns void
language plpgsql security definer set search_path='' as $$
begin
  update imaging_private.scan_requests set status='Expired',escalated_at=coalesce(escalated_at,escalate_at)
    where status='Requested' and reply_by<=now();
  update imaging_private.scan_requests set escalated_at=now()
    where status='Requested' and escalate_at<=now() and escalated_at is null;
end $$;
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('healthprovida-imaging-requests','* * * * *','select imaging_private.tick_requests()');
  end if;
end $$;

-- Scope each inbox server-side, including staff who are assigned to just one branch.
create function public.imaging_requests(center_id bigint default null) returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',r.id,'service_id',r.service_id,'service',r.service,'patient',r.patient,
    'center_name',c.practitioner_name,'location',r.location,'duration',r.duration,'price',r.price,'fee',r.fee,
    'scan_day',r.scan_day,'preferred',r.preferred,'alternative',r.alternative,'status',r.status,
    'reply_by',r.reply_by,'escalated_at',r.escalated_at,'starts_at',r.starts_at,'reason',r.reason,
    'held',coalesce(h.state='pending' and h.expires_at>now(),false),
    'alternatives',case when center_id is null and r.status in ('Expired','Declined') then
      (select jsonb_agg(choice) from (
        select alt.id service_id,cl.practitioner_name center_name,alt.location from public.imaging_services alt
        join public.imaging_centers ic on ic.clinic_id=alt.clinic_id
        join public.clinics cl on cl.id=ic.clinic_id
        where ic.lifecycle='Verified' and ic.expires_at>now() and cl.is_active and not ic.paused
          and alt.active and alt.confirmed and alt.clinic_id<>r.clinic_id
          and (alt.catalog_code=s.catalog_code or lower(alt.name)=lower(r.service))
        order by alt.price,alt.id limit 3
      ) choice) end)
  from imaging_private.scan_requests r
  join public.clinics c on c.id=r.clinic_id join public.imaging_services s on s.id=r.service_id
  left join public.imaging_checkouts h on h.reference=r.checkout_ref
  where r.status not in ('Booked','Review') and (
    (center_id is null and r.patient_id=auth.uid() and exists(
      select from public.profiles where id=auth.uid() and status='active'))
    or (r.clinic_id=center_id and public.imaging_role(center_id) in ('Provider Owner','Front Desk')
      and public.imaging_scope(center_id,r.location)))
  order by (r.status='Requested') desc, (r.status in ('Proposed','Accepted')) desc, r.reply_by,r.id
$$;

create function public.respond_imaging_request(request_key uuid, decision text,
  proposed_start timestamptz default null, decline_reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  r imaging_private.scan_requests;
  s public.imaging_services;
  local_start timestamp := proposed_start at time zone 'Africa/Lagos';
  period text;
begin
  select * into strict r from imaging_private.scan_requests where id=request_key for update;
  if coalesce(public.imaging_role(r.clinic_id),'') not in ('Provider Owner','Front Desk')
     or public.imaging_scope(r.clinic_id,r.location) is not true then
    raise exception 'Booking access required';
  end if;
  if r.status<>'Requested' or r.reply_by<=now() then raise exception 'Request already answered or expired'; end if;
  if decision='Declined' then
    if coalesce(length(trim(decline_reason)),0) not between 1 and 300 then raise exception 'Enter a short reason'; end if;
    update imaging_private.scan_requests set status=decision,responded_at=now(),reason=trim(decline_reason) where id=r.id;
    return;
  end if;
  select * into strict s from public.imaging_services where id=r.service_id;
  if proposed_start is null or decision is null or decision not in ('Accepted','Proposed') or
     not s.active or not s.confirmed or s.location<>r.location or s.duration<>r.duration or s.name<>r.service
     or not imaging_private.available(r.clinic_id,r.location,proposed_start,r.duration) then
    raise exception 'Scan unavailable. Check the schedule or choose another time.';
  end if;
  period:=case when local_start::time<'12:00' then 'Morning'
    when local_start::time<'17:00' then 'Afternoon' else 'Evening' end;
  if decision='Accepted' and (local_start::date<>r.scan_day or
    (period<>r.preferred and period is distinct from r.alternative)) then
    raise exception 'Outside the requested windows. Propose this time instead.';
  end if;
  update imaging_private.scan_requests set status=decision,starts_at=proposed_start,responded_at=now() where id=r.id;
end $$;

create function public.decide_imaging_request(request_key uuid, accept_time boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r imaging_private.scan_requests;
begin
  select * into r from imaging_private.scan_requests
    where id=request_key and patient_id=auth.uid() for update;
  if not found or not exists(select from public.profiles where id=auth.uid() and status='active')
    or r.status not in ('Proposed','Accepted','Requested') or (r.status='Requested' and r.reply_by<=now())
    or accept_time is null or (accept_time and r.status<>'Proposed')
    or exists(select from public.imaging_checkouts where reference=r.checkout_ref and state='pending' and expires_at>now())
    then raise exception 'Request changed. Refresh My scans.'; end if;
  if accept_time and not imaging_private.available(r.clinic_id,r.location,r.starts_at,r.duration) then
    raise exception 'Time unavailable. Decline this offer and request another time.';
  end if;
  update imaging_private.scan_requests set status=case when accept_time then 'Accepted' else 'Withdrawn' end
    where id=r.id;
end $$;

revoke all on function public.request_imaging_scan,public.imaging_requests,public.respond_imaging_request,
  public.decide_imaging_request,public.imaging_request_escalations,public.follow_up_imaging_request from public,anon;
grant execute on function public.request_imaging_scan,public.imaging_requests,public.respond_imaging_request,
  public.decide_imaging_request,public.imaging_request_escalations,public.follow_up_imaging_request to authenticated;

-- Use the same ten-minute hold, price snapshot and Paystack settlement for both paths.
-- Keep the six-argument service RPC for existing callers.
create or replace function public.begin_imaging_checkout(patient_key uuid, patient_name text, service_key uuid,
  slot timestamptz, expected_kobo bigint,attribution text, request_key uuid)
returns public.imaging_checkouts language plpgsql security definer set search_path='' as $$
declare r imaging_private.scan_requests; s public.imaging_services; h public.imaging_checkouts; rules jsonb; fee bigint;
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
  if request_key is not null then
    select * into r from imaging_private.scan_requests where id=request_key and patient_id=patient_key
      and service_id=s.id and status='Accepted' and starts_at=slot for update;
    if not found or not s.active or not s.confirmed or s.location<>r.location or s.name<>r.service
      or s.duration<>r.duration or expected_kobo is distinct from ((r.price+r.fee)*100)::bigint
      or s.price<>r.price or (r.fee*100)::bigint<>fee
      or not imaging_private.available(r.clinic_id,r.location,slot,r.duration) then
      raise exception 'Scan or price unavailable';
    end if;
    patient_name:=r.patient;
    attribution:=r.source;
  elsif expected_kobo is distinct from (s.price*100)::bigint+fee or
    not exists(select from public.imaging_slots(service_key,(slot at time zone 'Africa/Lagos')::date) where starts_at=begin_imaging_checkout.slot)
    then raise exception 'Scan or price unavailable'; end if;
  insert into public.imaging_checkouts(patient_id,patient,clinic_id,service_id,service,location,duration,
    turnaround,starts_at,amount_kobo,expires_at,booker,payer,policy,scan_kobo,fee_kobo,margin_kobo,source)
  values(patient_key,trim(patient_name),s.clinic_id,s.id,s.name,s.location,s.duration,s.turnaround,slot,
    expected_kobo,least(now()+interval '10 minutes',slot),patient_key,patient_key,rules,expected_kobo-fee,fee,
    coalesce((select margin_kobo from imaging_private.margins where service_id=s.id and agreement='self'),0),
    case when attribution in ('button','qr','link','promoted') then attribution else 'directory' end) returning * into h;
  if request_key is not null then
    update imaging_private.scan_requests set checkout_ref=h.reference where id=r.id;
  end if;
  insert into imaging_private.events(clinic_id,event,subject,source) values(s.clinic_id,'slot_held',substring(h.reference from 5)::uuid,h.source);
  return h;
end $$;

revoke all on function public.begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint,text,uuid) to service_role;

create or replace function public.begin_imaging_checkout(patient_key uuid, patient_name text, service_key uuid,
  slot timestamptz, expected_kobo bigint, attribution text default 'directory')
returns public.imaging_checkouts language sql security definer set search_path='' as $$
  select public.begin_imaging_checkout(patient_key,patient_name,service_key,slot,expected_kobo,attribution,null)
$$;

-- Payment callbacks already serialise on the centre and are idempotent.
create function imaging_private.finish_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update imaging_private.scan_requests set status=case when new.state='completed' then 'Booked' else 'Review' end
    where checkout_ref=new.reference and status='Accepted';
  return new;
end $$;
create trigger imaging_request_settlement after update of state on public.imaging_checkouts
  for each row when (new.state in ('completed','review') and old.state is distinct from new.state)
  execute function imaging_private.finish_request();
commit;
