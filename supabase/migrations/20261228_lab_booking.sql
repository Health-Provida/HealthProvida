begin;
-- A service is local to the organisation. Its offers can vary by site and method.
create table lab_private.master(id bigint generated always as identity primary key,name text unique not null,
 synonyms text[] default '{}',category text not null,sample text not null,preparation text not null);
insert into lab_private.master(name,synonyms,category,sample,preparation) values
 ('Full Blood Count (FBC)','{FBC,CBC}','Haematology','Blood','Confirm preparation with the laboratory'),
 ('Malaria Parasite (MP)','{MP}','Microbiology','Blood','Confirm preparation with the laboratory'),
 ('Lipid Profile','{"Lipid panel"}','Chemical Pathology','Blood','Confirm preparation with the laboratory'),
 ('HbA1c','{"Glycated haemoglobin"}','Chemical Pathology','Blood','Confirm preparation with the laboratory'),
 ('Liver Function Test (LFT)','{LFT}','Chemical Pathology','Blood','Confirm preparation with the laboratory'),
 ('Urinalysis','{"Urine analysis"}','Chemical Pathology','Urine','Confirm preparation with the laboratory');
alter table lab_test_catalog add column master_id bigint references lab_private.master;
update lab_test_catalog t set master_id=m.id from lab_private.master m where lower(t.name)=lower(m.name);
create table lab_private.calendar(branch bigint references lab_branches,method text check(method in ('walkin','home')),
 mode text not null default 'request' check(mode in ('instant','request')),paused boolean default false,
 capacity int not null default 1 check(capacity between 1 and 500),notice int not null default 0 check(notice>=0),
 buffer int not null default 0 check(buffer between 0 and 720),areas text[] not null default '{}',
 fee numeric(12,2) not null default 0 check(fee>=0),blackouts tstzrange[] not null default '{}',
 hours jsonb not null,confirmed_at timestamptz default now(),primary key(branch,method));
create table lab_private.offers(test bigint references lab_test_catalog,branch bigint,method text,
 price numeric(12,2) not null check(price>=0),price_type text not null check(price_type in ('fixed','from','on-request')),
 currency text not null default 'NGN' check(currency='NGN'),duration int not null check(duration between 5 and 480),
 turnaround int not null check(turnaround>0),priced_at timestamptz default now(),active boolean default true,
 margin numeric(12,2) not null default 0 check(margin>=0),agreement text,check(margin=0 or length(trim(coalesce(agreement,'')))>0),
 foreign key(branch,method) references lab_private.calendar,primary key(test,branch,method));
create table lab_private.promotions(id uuid primary key default gen_random_uuid(),org bigint references lab_organizations,
 starts date not null,ends date not null,price numeric not null check(price>=0),impressions bigint default 0,clicks bigint default 0,check(ends>=starts));
create table lab_private.visits(id uuid primary key default gen_random_uuid(),patient uuid not null references profiles,
 booker uuid not null references profiles,payer uuid not null references profiles,org bigint not null references lab_organizations,
 branch bigint,method text,path text not null,tests bigint[] not null,quote jsonb not null,starts timestamptz not null,
 ends timestamptz not null,reserved_until timestamptz not null,address text,area text,alternative text,source text,
 state text not null,escalate_at timestamptz,deadline timestamptz,proposed jsonb,reason text,collector uuid references profiles,
 code text unique,checked_in timestamptz,checked_by uuid,order_id bigint unique references lab_orders,
 payment text default 'Unpaid',cover text default 'Self-pay',policy jsonb default '{"cancelPercent":100}',
 created timestamptz default now(),foreign key(branch,method) references lab_private.calendar);
create index lab_capacity on lab_private.visits(branch,method,starts,reserved_until);
create table public.lab_checkouts(reference text primary key default 'LAB-'||gen_random_uuid(),patient_id uuid not null,
 appointment_id uuid not null references lab_private.visits,amount_kobo bigint not null check(amount_kobo>0),
 state text default 'pending',access_code text,expires_at timestamptz default now()+interval '10 minutes',snapshot jsonb not null);
alter table lab_checkouts enable row level security;
revoke all on lab_checkouts from public,anon,authenticated;
grant all on lab_checkouts to service_role;
create unique index lab_active_payment on lab_checkouts(appointment_id) where state in ('pending','completed');
create table lab_private.refunds(reference text primary key references lab_checkouts,amount_kobo bigint,state text default 'Pending',created timestamptz default now());
create table lab_private.tasks(visit uuid references lab_private.visits,kind text,created timestamptz default now(),closed timestamptz,primary key(visit,kind));
create table lab_private.settlements(visit uuid primary key references lab_private.visits,expected date,paid numeric,reference text,updated timestamptz default now());
alter table lab_orders add column accepted_at timestamptz,add column accepted_by uuid,
 add column cancelled_by uuid,add column cancel_reason text,add column completed_at timestamptz;
alter table lab_samples add column specimen text;
alter table lab_order_tests add column stage text default 'awaiting';
create unique index lab_specimen_reference on lab_samples(lab_id,lower(specimen)) where specimen is not null;

-- One public, verified projection. Legacy clinic checkout must not bypass branch holds.
create view lab_private.directory as
 select l.id org,l.name lab,b.id branch,b.name site,b.address,c.method,c.mode,c.hours,c.areas,c.fee,
 c.paused,o.test,o.price,o.price_type,o.currency,o.margin,o.price+o.margin total,o.priced_at,o.duration,o.turnaround,
 t.name local_name,m.id master,m.name,m.sample,m.synonyms,m.category,m.preparation,p.id promotion,l.settings->>'photo' photo
 from lab_private.offers o join lab_private.calendar c using(branch,method)
 join lab_branches b on b.id=c.branch join lab_organizations l on l.id=b.lab_id
 join lab_test_catalog t on t.id=o.test and t.lab_id=l.id join lab_private.master m on m.id=t.master_id
 left join lateral(select id from lab_private.promotions where org=l.id and (now() at time zone 'Africa/Lagos')::date between starts and ends order by starts desc limit 1)p on true
 where lab_private.visible(l) and b.is_active and t.is_active and o.active;
create function public.lab_directory() returns setof jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select to_jsonb(d) from lab_private.directory d order by d.lab,d.branch,d.method,d.name
$$;
create or replace function public.search_lab_offerings(public.clinics) returns jsonb
 language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('key','lab-'||d.test,'name',d.name,'specialties',array[d.category]||d.synonyms,
 'price',d.total+d.fee,'home',d.method='home','acceptsClinicSlots',false,'branch',d.branch,'lab',d.org)),'[]')
 from lab_private.directory d join clinic_lab_partners p on p.lab_id=d.org where p.clinic_id=$1.id
$$;
create or replace view bookable_lab_tests with (security_invoker=false) as
 select cp.clinic_id,d.test id,d.local_name name,d.category,d.total::numeric(10,2) hp_price from lab_private.directory d
 join clinic_lab_partners cp on cp.lab_id=d.org where false;

create function lab_private.quote(site bigint,kind text,items bigint[]) returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare q jsonb;
begin
 select jsonb_build_object('org',min(org),'fee',max(fee),'margin',sum(margin),'total',sum(total)+max(fee),
 'currency','NGN','minutes',case when kind='home' then 120 else max(duration) end,
 'request',bool_or(mode='request' or price_type<>'fixed'),'lines',jsonb_agg(jsonb_build_object(
 'id',test,'master',master,'name',local_name,'price',price,'margin',margin,'preparation',preparation,'type',price_type) order by test))
 into q from lab_private.directory where branch=$1 and method=kind and test=any(items) and not paused
 having count(*)=cardinality(items) and count(*)>0 and count(distinct master)=count(*);
 if q is null then raise exception 'Choose available tests at one branch with the same collection method'; end if;
 return q;
end $$;
create function lab_private.reply_deadline(hours jsonb, submitted timestamptz, minutes int)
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


create function lab_private.available(site bigint,kind text,at_time timestamptz,minutes int,ignore_id uuid default null)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare c lab_private.calendar; local_start timestamp:=at_time at time zone 'Africa/Lagos'; period jsonb;
 finish timestamptz:=at_time+make_interval(mins=>minutes); buffered timestamptz;
begin
 select * into strict c from lab_private.calendar where branch=site and method=kind;
 period:=c.hours->(extract(isodow from local_start)::int::text);
 buffered:=finish+make_interval(mins=>c.buffer);
 if at_time is null or c.paused or at_time<=now()+make_interval(mins=>c.notice) or period->>'open' is null
 or local_start::time<(period->>'open')::time or (finish at time zone 'Africa/Lagos')>local_start::date+(period->>'close')::time
 or tstzrange(at_time,buffered,'[)') && any(c.blackouts) then return false; end if;
 return (select count(*)<c.capacity from lab_private.visits v where branch=site and method=kind and id is distinct from ignore_id
 and (state='Confirmed' or state='Checkout' and exists(select from lab_checkouts where appointment_id=v.id and state='pending' and expires_at>now()))
 and starts<buffered and reserved_until>at_time);
end $$;
create function public.lab_slots(site bigint,kind text,items bigint[],day date) returns jsonb language plpgsql
 security definer set search_path=public,pg_temp as $$
declare q jsonb:=lab_private.quote(site,kind,items); h jsonb; slots jsonb;
begin
 select hours->(extract(isodow from day)::int::text) into h from lab_private.calendar where branch=site and method=kind;
 select jsonb_agg(t order by t) into slots from generate_series((day+(h->>'open')::time) at time zone 'Africa/Lagos',
 (day+(h->>'close')::time) at time zone 'Africa/Lagos',interval '15 minutes') t
 where lab_private.available(site,kind,t,(q->>'minutes')::int);
 return jsonb_build_object('quote',q,'slots',coalesce(slots,'[]'));
end $$;
create function lab_private.alert(v lab_private.visits,topic text) returns void language plpgsql set search_path=public,pg_temp as $$
declare s record;
begin
 for s in select p.id,p.email from lab_staff t join profiles p on p.id=t.user_id join lab_organizations l on l.id=t.lab_id
 where t.lab_id=v.org and t.is_active and (l.owner_id=t.user_id or t.branch_id=v.branch) loop
  perform lab_private.notify(topic||'/'||v.id||'/'||s.id,s.email,topic,'/lab/orders',v.order_id);
  insert into lab_notifications(lab_id,user_id,title,body,reference_id,reference_type)
  select v.org,s.id,topic,'Open your branch worklist to review.',v.order_id,v.id::text
  where not exists(select from lab_notifications where user_id=s.id and reference_type=v.id::text and title=topic);
 end loop;
end $$;

create function public.lab_reserve(site bigint,kind text,items bigint[],slot timestamptz,location text,district text,
 alternative_window text,expected jsonb,attribution text default 'directory') returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare q jsonb; u uuid:=auth.uid(); v lab_private.visits; c lab_private.calendar; finish timestamptz; request boolean;
begin
 if not exists(select from profiles where id=u and status='active') then raise exception 'Sign in'; end if;
 select * into strict c from lab_private.calendar where branch=site and method=kind for update;
 q:=lab_private.quote(site,kind,items); request:=(q->>'request')::boolean;
 if q is distinct from expected then raise exception 'Review the changed price'; end if;
 if kind='home' and (coalesce(length(trim(location)),0)<5 or district is null or not district=any(c.areas)) then raise exception 'Confirm your address and service area'; end if;
 if not lab_private.available(site,kind,slot,(q->>'minutes')::int) then raise exception 'Select a later time'; end if;
 if not request and not (lab_slots(site,kind,items,(slot at time zone 'Africa/Lagos')::date)->'slots' @> jsonb_build_array(slot)) then raise exception 'Use an offered slot'; end if;
 finish:=slot+make_interval(mins=>(q->>'minutes')::int);
 insert into lab_private.visits(patient,booker,payer,org,branch,method,path,tests,quote,starts,ends,reserved_until,address,area,alternative,source,state,escalate_at,deadline)
 values(u,u,u,(q->>'org')::bigint,site,kind,case when request then 'Request' else 'Instant' end,items,q,slot,finish,
 finish+make_interval(mins=>c.buffer),case when kind='home' then location end,district,alternative_window,left(attribution,80),
 case when request then 'Requested' else 'Ready for checkout' end,
 case when request then lab_private.reply_deadline(c.hours,now(),60) end,case when request then lab_private.reply_deadline(c.hours,now(),120) end) returning * into v;
 if request then
  if v.deadline is null then raise exception 'Opening hours unavailable'; end if;
  perform lab_private.alert(v,'New booking request');
 end if;
 return v.id;
end $$;
create function lab_private.close_visit(v lab_private.visits,outcome text,note text) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 update lab_private.visits set state=outcome,reason=note,payment=case when payment='Paid' then 'Refund pending' else 'Voided' end where id=v.id;
 update lab_private.tasks set closed=now() where visit=v.id and closed is null;
 update lab_checkouts set state='expired' where appointment_id=v.id and state='pending';
 insert into lab_private.refunds(reference,amount_kobo) select reference,
 round(amount_kobo*case when outcome='Cancelled' then (v.policy->>'cancelPercent')::numeric/100 else 1 end)
 from lab_checkouts where appointment_id=v.id and state='completed' on conflict do nothing;
 update lab_private.jobs set cancelled=true where order_id=v.order_id and sent is null;
 perform lab_private.notify(outcome||'/'||v.id,(select email from profiles where id=v.patient),'Booking '||lower(outcome),'/appointments');
 if v.payment='Paid' then perform lab_private.notify('refund/'||v.id,(select email from profiles where id=v.patient),'Refund pending','/appointments'); end if;
end $$;
create function public.lab_respond(visit_id uuid,decision text,proposal timestamptz default null,note text default null,
 new_fee numeric default null,quoted_prices jsonb default '{}',new_method text default null,home_address text default null,home_district text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v lab_private.visits; q jsonb; at_time timestamptz; staff boolean; c lab_private.calendar; finish timestamptz; kind text; original jsonb; line jsonb; revised jsonb:='[]'; cost numeric;
begin
 select * into strict v from lab_private.visits where id=visit_id for update;
 staff:=v.state='Requested' and lab_private.member(v.org,v.branch);
 if staff then
  if clock_timestamp()>=v.deadline then raise exception 'Reply deadline passed'; end if;
 elsif v.patient is distinct from auth.uid() or v.state<>'Awaiting patient decision' then raise exception 'Request is unavailable'; end if;
 update lab_private.tasks set closed=now() where visit=v.id and closed is null;
 if decision='decline' then
  if coalesce(trim(note),'')='' then raise exception 'Provide a reason'; end if;
  perform lab_private.close_visit(v,'Declined',note);return;
 end if;
 if decision not in ('accept','propose') or decision is null or (not staff and decision<>'accept') then raise exception 'Invalid decision'; end if;
 kind:=case when not staff then v.proposed->>'method' when decision='propose' then coalesce(new_method,v.method) else v.method end;
 select * into strict c from lab_private.calendar where branch=v.branch and method=kind for update;
 if kind='home' and not staff and v.method='walkin' then
  if coalesce(length(trim(home_address)),0)<5 or home_district is null or not home_district=any(c.areas) then raise exception 'Confirm address and district';end if;
  v.address:=home_address;v.area:=home_district;
 end if;
 if kind='home' and v.method='home' and not v.area=any(c.areas) then raise exception 'This address is outside the service area';end if;
 q:=lab_private.quote(v.branch,kind,v.tests);
 original:=q;
 at_time:=case when not staff then (v.proposed->>'starts')::timestamptz when decision='propose' then proposal else v.starts end;
 if not lab_private.available(v.branch,kind,at_time,(q->>'minutes')::int,v.id) then raise exception 'Window no longer available'; end if;
 if decision='propose' then
  for line in select value from jsonb_array_elements(q->'lines') loop
   if quoted_prices ? (line->>'id') then
    cost:=round((quoted_prices->>(line->>'id'))::numeric,2);
    if cost is null or cost<=0 or not lab_private.member(v.org,null,true) or line->>'type'='fixed'
     then raise exception 'Owner quote required for variable prices'; end if;
    q:=q||jsonb_build_object('total',(q->>'total')::numeric-(line->>'price')::numeric+cost);
    line:=line||jsonb_build_object('price',cost);
   end if;
   if (line->>'price')::numeric<=0 then raise exception 'Provide a quote for each test';end if;
   revised:=revised||jsonb_build_array(line);
  end loop;
  q:=q||jsonb_build_object('lines',revised);
  if new_fee is not null and new_fee<>(q->>'fee')::numeric then
   if not lab_private.member(v.org,null,true) or new_fee<0 or new_fee<>round(new_fee,2) or kind<>'home' then raise exception 'Owner required for fee changes'; end if;
   q:=q||jsonb_build_object('fee',new_fee,'total',(q->>'total')::numeric-(q->>'fee')::numeric+new_fee);
  end if;
  update lab_private.visits set state='Awaiting patient decision',proposed=jsonb_build_object('starts',at_time,'quote',q,'method',kind,'areas',c.areas,'original',original) where id=v.id;
 else
  if not staff then
   if q is distinct from v.proposed->'original' then raise exception 'Quote changed'; end if;
   q:=v.proposed->'quote';
  elsif q is distinct from v.quote or exists(select from jsonb_array_elements(q->'lines') x where x->>'type'<>'fixed')
    then raise exception 'Send a proposal for patient approval'; end if;
  if (q->>'total')::numeric<=0 then raise exception 'Set a price before accepting'; end if;
  finish:=at_time+make_interval(mins=>(q->>'minutes')::int);
  update lab_private.visits set state='Ready for checkout',method=kind,address=case when kind='home' then v.address end,area=case when kind='home' then v.area end,quote=q,starts=at_time,ends=finish,reserved_until=finish+make_interval(mins=>c.buffer) where id=v.id;
 end if;
 perform lab_private.notify('response/'||v.id||'/'||decision,(select email from profiles where id=v.patient),'Booking request updated','/appointments');
end $$;

create function public.begin_lab_checkout(patient_key uuid,visit_id uuid,expected_kobo bigint) returns lab_checkouts
 language plpgsql security definer set search_path=public,pg_temp as $$
declare v lab_private.visits; payment_row lab_checkouts; q jsonb;
begin
 select * into strict v from lab_private.visits where id=visit_id and patient=patient_key for update;
 perform 1 from lab_private.calendar where branch=v.branch and method=v.method for update;
 if v.state not in ('Ready for checkout','Checkout') or expected_kobo is distinct from round((v.quote->>'total')::numeric*100)::bigint then raise exception 'Review quote'; end if;
 update lab_checkouts set state='expired' where appointment_id=v.id and state='pending' and expires_at<=now();
 select * into payment_row from lab_checkouts where appointment_id=v.id and state='pending';
 if found then return payment_row; end if;
 q:=lab_private.quote(v.branch,v.method,v.tests);
 if q is distinct from coalesce(v.proposed->'original',v.quote)
 or not lab_private.available(v.branch,v.method,v.starts,(q->>'minutes')::int,v.id) then raise exception 'Availability or price changed'; end if;
 insert into lab_checkouts(patient_id,appointment_id,amount_kobo,snapshot) values(patient_key,v.id,expected_kobo,v.quote) returning * into payment_row;
 update lab_private.visits set state='Checkout' where id=v.id;
 return payment_row;
end $$;
create function public.settle_lab_checkout(ref text,paid_amount bigint,paid_currency text,succeeded boolean) returns lab_checkouts
language plpgsql security definer set search_path=public,pg_temp as $$
declare v lab_private.visits; p lab_checkouts; oid bigint; mail text; pass text;
begin
 select * into strict v from lab_private.visits where id=(select appointment_id from lab_checkouts where reference=ref) for update;
 select * into strict p from lab_checkouts where reference=ref for update;
 if p.state in ('completed','review') then return p; end if;
 if succeeded is not true then
  if p.state='pending' then
   update lab_checkouts set state='failed' where reference=ref returning * into p;
   update lab_private.visits set state='Ready for checkout' where id=v.id;
  end if;
  return p;
 end if;
 if p.state<>'pending' or v.state<>'Checkout' or p.amount_kobo is distinct from paid_amount or paid_currency is distinct from 'NGN'
  or p.expires_at<=clock_timestamp() or not exists(select from lab_organizations l where id=v.org and lab_private.visible(l)) then
  update lab_checkouts set state='review' where reference=ref returning * into p;
  insert into lab_private.refunds(reference,amount_kobo) values(ref,paid_amount) on conflict do nothing;
  return p;
 end if;
 insert into lab_orders(lab_id,patient_id,created_by,payer,order_number,branch_id,collection_type,collection_address,collection_date,collection_time)
 values(v.org,v.patient,v.booker,v.cover,generate_lab_order_number(),v.branch,v.method,v.address,
 (v.starts at time zone 'Africa/Lagos')::date,(v.starts at time zone 'Africa/Lagos')::time) returning id into oid;
 insert into lab_order_tests(order_id,test_id,test_name,price) select oid,(x->>'id')::bigint,x->>'name',(x->>'price')::numeric+(x->>'margin')::numeric
 from jsonb_array_elements(p.snapshot->'lines') x;
 loop
  pass:=upper(left(gen_random_uuid()::text,6));
  exit when not exists(select from lab_private.visits where code=pass);
 end loop;
 update lab_private.visits set state='Confirmed',payment='Paid',order_id=oid,code=pass where id=v.id returning * into v;
 update lab_checkouts set state='completed' where reference=ref returning * into p;
 insert into lab_private.events values('lab_order_placed',v.id,v.org,now());
 insert into lab_private.settlements(visit) values(v.id);
 perform lab_private.alert(v,'Appointment alert');
 select email into mail from profiles where id=v.patient;
 perform lab_private.notify('confirmed/'||v.id,mail,'Booking confirmed','/appointments',oid);
 if v.starts>now()+interval '24 hours' then perform lab_private.notify('day/'||v.id,mail,'Appointment reminder','/appointments',oid,v.starts-interval '24 hours'); end if;
 if v.starts>now()+interval '2 hours' then perform lab_private.notify('soon/'||v.id,mail,'Upcoming appointment','/appointments',oid,v.starts-interval '2 hours'); end if;
 return p;
end $$;
revoke all on function begin_lab_checkout,settle_lab_checkout,lab_reserve,lab_respond,lab_directory,lab_slots from public,anon,authenticated;
grant execute on function begin_lab_checkout,settle_lab_checkout to service_role;
grant execute on function lab_directory,lab_slots to anon,authenticated;
grant execute on function lab_reserve,lab_respond to authenticated;
commit;
