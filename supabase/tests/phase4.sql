-- Disposable database regression: no provider calls, all changes rolled back.
begin;
insert into auth.users(id,email) values ('40000000-0000-4000-8000-000000000004','checkout@example.invalid');
update profiles set phone='+2348000000000' where id='40000000-0000-4000-8000-000000000004';
do $$
declare patient uuid:='40000000-0000-4000-8000-000000000004'; clinic bigint; slot bigint; lab bigint; test_key bigint; c booking_checkouts; retry booking_checkouts;
begin
 insert into clinics(practitioner_name,practice_type,address,phone) values('Checkout test clinic','Clinic','Test','000') returning id into clinic;
 insert into appointment_slots(clinic_id,slot_date,slot_time) values(clinic,((now()+interval '24 hours') at time zone 'Africa/Lagos')::date,((now()+interval '24 hours') at time zone 'Africa/Lagos')::time) returning id into slot;
 c:=begin_booking_checkout(patient,slot,clinic,'general_practitioner',null,'Test');
 retry:=begin_booking_checkout(patient,slot,clinic,'general_practitioner',null,'Test');
 if retry.reference<>c.reference or c.amount_kobo<>1000000 then raise exception 'Quote or retry failed'; end if;
 c:=settle_booking_checkout(c.reference,1000000,'NGN',true);
 retry:=settle_booking_checkout(c.reference,1000000,'NGN',true);
 if c.state<>'completed' or c.appointment_id<>retry.appointment_id then raise exception 'Settlement failed'; end if;
 perform enqueue_booking_reminders(); perform enqueue_booking_reminders();
 if (select count(*) from notification_outbox where appointment_id=c.appointment_id)<>4 then raise exception 'Expected two confirmations and two reminders'; end if;
 if (select count(*) from claim_notices() where appointment_id=c.appointment_id)<>4 then raise exception 'Delivery claim failed'; end if;
 if exists(select from claim_notices() where appointment_id=c.appointment_id) then raise exception 'Leased duplicate'; end if;
 insert into appointment_slots(clinic_id,slot_date,slot_time) values(clinic,current_date+3,'15:00') returning id into slot;
 c:=begin_booking_checkout(patient,slot,clinic,'specialist',null,'Test');
 c:=settle_booking_checkout(c.reference,1,'NGN',true);
 if c.state<>'review' or c.appointment_id is not null then raise exception 'Mismatch fulfilled'; end if;
 c:=begin_booking_checkout(patient,slot,clinic,'specialist',null,'Test');
 update booking_checkouts set expires_at=now()-interval '1 minute' where reference=c.reference;
 perform expire_booking_holds();
 c:=settle_booking_checkout(c.reference,c.amount_kobo,'NGN',true);
 if c.state<>'review' or (select is_booked from appointment_slots where id=slot) then raise exception 'Expired hold not released'; end if;
 insert into lab_organizations(owner_id,name,slug) values(patient,'Payment test lab','payment-test-lab') returning id into lab;
 insert into clinic_lab_partners values(clinic,lab);
 insert into lab_test_catalog(lab_id,name,category,lab_price,hp_price) values(lab,'Example','Test',20,25) returning id into test_key;
 c:=begin_booking_checkout(patient,slot,clinic,'laboratory',test_key,'Test',2500);
 c:=settle_booking_checkout(c.reference,2500,'NGN',true);
 perform settle_booking_checkout(c.reference,2500,'NGN',true);
 if (select count(*) from lab_order_tests ot join lab_orders o on o.id=ot.order_id where o.lab_id=lab and ot.test_id=test_key and o.patient_id=patient)<>1
 then raise exception 'Diagnostic order not fulfilled exactly once'; end if;
end $$;
-- Approval and notification run in the same transaction.
update profiles set role='admin' where id='40000000-0000-4000-8000-000000000004';
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000004',true);
do $$
declare app uuid; result json;
begin
 insert into provider_applications(practitioner_name,practitioner_type,email,phone,address)
 values('Phase four application','Clinic','application@example.invalid','000','Test address') returning id into app;
 result:=approve_provider_application(app);
 if not exists(select from clinics where id=(result->>'clinic_id')::bigint and practitioner_name='Phase four application') then raise exception 'Clinic creation failed'; end if;
 if not exists(select from notification_outbox where recipient='application@example.invalid' and event_key like 'application/%') then raise exception 'Approval notice missing'; end if;
end $$;
rollback;
