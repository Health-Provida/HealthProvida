begin;
alter table contact_messages add column if not exists phone text;
alter table appointments add column payment_status text, add column transaction_id text unique;
-- A clinic slot must belong to a collection site for the laboratory that priced the test.
create table clinic_lab_partners (
 clinic_id bigint references clinics on delete cascade, lab_id bigint references lab_organizations on delete cascade,
 primary key(clinic_id,lab_id)
);
alter table clinic_lab_partners enable row level security;
create policy clinic_lab_directory on clinic_lab_partners for select using(true);
create policy clinic_lab_governance on clinic_lab_partners for all to authenticated using(has_admin_write()) with check(has_admin_write());
insert into clinic_lab_partners select c.id,l.id from clinics c join lab_organizations l on l.owner_id=c.owner_id
 and lower(trim(l.name))=lower(trim(c.practitioner_name)) where l.is_active;
create view bookable_lab_tests with (security_invoker=true) as
 select cp.clinic_id,t.id,t.name,t.category,t.hp_price from lab_test_catalog t
 join clinic_lab_partners cp on cp.lab_id=t.lab_id where t.is_active;
grant select on bookable_lab_tests to anon,authenticated;
create table booking_checkouts (
 reference uuid primary key default gen_random_uuid(), patient_id uuid not null references profiles,
 slot_id bigint not null references appointment_slots, clinic_id bigint not null references clinics,
 service text not null, test_id bigint references lab_test_catalog, notes text, amount_kobo bigint not null check(amount_kobo>0),
 currency text not null default 'NGN', state text not null default 'pending'
 check(state in ('pending','completed','failed','expired','review')), access_code text,
 appointment_id uuid references appointments, expires_at timestamptz not null default now()+interval '20 minutes'
);
alter table booking_checkouts enable row level security;
revoke all on booking_checkouts from public, anon, authenticated;
create unique index checkout_slot_hold on booking_checkouts(slot_id) where state='pending';

create function expire_booking_holds() returns void language plpgsql set search_path=public as $$
begin
 with released as (update booking_checkouts set state='expired' where state='pending' and expires_at<=now() returning slot_id)
 update appointment_slots s set is_booked=false from released where s.id=released.slot_id
 and not exists(select from appointments a where a.slot_id=s.id and a.status<>'cancelled');
end $$;

create function begin_booking_checkout(patient uuid, slot_key bigint, clinic_key bigint, kind text, test_key bigint, booking_notes text, expected_kobo bigint default null)
returns booking_checkouts language plpgsql set search_path=public as $$
declare s appointment_slots; existing booking_checkouts; price bigint;
begin
 perform expire_booking_holds();
 perform pg_advisory_xact_lock(hashtextextended(patient::text || clinic_key::text,0));
 if not exists(select from profiles where id=patient and status='active') or not exists(select from clinics where id=clinic_key and is_active) then raise exception 'Booking unavailable'; end if;
 select * into strict s from appointment_slots where id=slot_key and clinic_id=clinic_key for update;
 if (s.slot_date+s.slot_time) at time zone 'Africa/Lagos' <= now() then raise exception 'Slot has passed'; end if;
 select * into existing from booking_checkouts where slot_id=slot_key and state='pending';
 if found and existing.patient_id=patient and existing.service=kind and existing.test_id is not distinct from test_key then
   if expected_kobo is not null and expected_kobo<>existing.amount_kobo then raise exception 'Price changed'; end if;
   return existing;
 end if;
 if exists(select from booking_checkouts c join appointment_slots held on held.id=c.slot_id where c.patient_id=patient and c.clinic_id=clinic_key and c.state='pending' and held.slot_date=s.slot_date) then raise exception 'An active checkout already exists'; end if;
 if s.is_booked then raise exception 'Slot unavailable'; end if;
 if exists(select from appointments where patient_id=patient and clinic_id=clinic_key and appointment_date=s.slot_date and status in ('confirmed','pending'))
 then raise exception 'An appointment already exists for this date'; end if;
 case kind when 'general_practitioner' then price:=1000000;
 when 'specialist' then price:=6000000;
 when 'laboratory' then select round(hp_price*100) into strict price from bookable_lab_tests where id=test_key and clinic_id=clinic_key;
 else raise exception 'Unknown service'; end case;
 if expected_kobo is not null and expected_kobo<>price then raise exception 'Price changed'; end if;
 if kind<>'laboratory' and test_key is not null then raise exception 'Unexpected test'; end if;
 insert into booking_checkouts(patient_id,slot_id,clinic_id,service,test_id,notes,amount_kobo)
 values(patient,slot_key,clinic_key,kind,test_key,left(booking_notes,4000),price) returning * into existing;
 update appointment_slots set is_booked=true where id=slot_key;
 return existing;
end $$;

create function settle_booking_checkout(ref uuid, paid_amount bigint, paid_currency text, succeeded boolean)
returns booking_checkouts language plpgsql set search_path=public as $$
declare c booking_checkouts; s appointment_slots; t lab_test_catalog; order_key bigint;
begin
 select * into strict c from booking_checkouts where reference=ref for update;
 if c.state='completed' then return c; end if;
 if not succeeded then
   if c.state='pending' then
     update appointment_slots set is_booked=false where id=c.slot_id;
     update booking_checkouts set state='failed' where reference=ref returning * into c;
   end if;
   return c;
 end if;
 if c.state<>'pending' or c.amount_kobo<>paid_amount or c.currency<>paid_currency then
   if c.state='pending' then update appointment_slots set is_booked=false where id=c.slot_id; end if;
   update booking_checkouts set state='review' where reference=ref returning * into c; return c;
 end if;
 select * into strict s from appointment_slots where id=c.slot_id for update;
 insert into appointments(patient_id,clinic_id,slot_id,appointment_date,appointment_time,status,notes,payment_status,transaction_id)
 values(c.patient_id,c.clinic_id,c.slot_id,s.slot_date,s.slot_time,'confirmed',concat('Ref: ',ref,' | ',c.notes),'completed',ref::text)
 returning id into c.appointment_id;
 if c.service='laboratory' then
   select * into strict t from lab_test_catalog where id=c.test_id;
   insert into lab_orders(lab_id,patient_id,created_by,order_number,collection_date,collection_time)
   values(t.lab_id,c.patient_id,c.patient_id,generate_lab_order_number(),s.slot_date,s.slot_time) returning id into order_key;
   insert into lab_order_tests(order_id,test_id,test_name,price) values(order_key,t.id,t.name,c.amount_kobo/100.0);
 end if;
 update booking_checkouts set state='completed',appointment_id=c.appointment_id where reference=ref returning * into c;
 return c;
end $$;
-- An authenticated client may manage appointments but cannot certify a charge or take a held slot.
create function guard_booking_payment() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if auth.role() in ('authenticated','anon') then
   if tg_op='INSERT' then
     if new.payment_status is not null or new.transaction_id is not null then raise exception 'Server verification required'; end if;
   elsif (new.payment_status,new.transaction_id) is distinct from (old.payment_status,old.transaction_id) then raise exception 'Server verification required'; end if;
   if tg_op='INSERT' or new.slot_id is distinct from old.slot_id then
     perform 1 from appointment_slots where id=new.slot_id for update;
     if exists(select from booking_checkouts where slot_id=new.slot_id and state='pending') then raise exception 'Slot held for checkout'; end if;
   end if;
 end if;
 return new;
end $$;
create trigger booking_payment_guard before insert or update on appointments for each row execute function guard_booking_payment();
revoke all on function begin_booking_checkout(uuid,bigint,bigint,text,bigint,text,bigint),settle_booking_checkout(uuid,bigint,text,boolean),expire_booking_holds() from public,anon,authenticated;
grant execute on function begin_booking_checkout(uuid,bigint,bigint,text,bigint,text,bigint),settle_booking_checkout(uuid,bigint,text,boolean),expire_booking_holds() to service_role;
grant all on booking_checkouts to service_role;
commit;
