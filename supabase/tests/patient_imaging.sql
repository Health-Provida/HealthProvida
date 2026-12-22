begin;
insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround,confirmed)
values (1,'Brain MRI','MRI','Main',12500.50,30,'1 day',true),(1,'Draft','MRI','Main',500,30,'1 day',false);
insert into imaging_blockouts(clinic_id,day,reason) values(1,current_date+3,'Holiday');
set local role anon;
do $$ begin
  assert (select count(*) from imaging_directory())=1;
  assert not exists(select from imaging_slots((select service_id from imaging_directory()),current_date+3));
  assert not has_function_privilege('my_imaging_scans()', 'execute');
end $$;
reset role;
do $$
declare
  svc uuid:=(select service_id from imaging_directory());
  slot timestamptz:=(select starts_at from imaging_slots(svc,current_date+2) limit 1);
  pid uuid:='00000000-0000-0000-0000-000000000003';
  h imaging_checkouts;
begin
  assert slot is not null;
  begin
    perform begin_imaging_checkout(pid,'Patient',svc,slot,1);
    assert false;
  exception when raise_exception then assert sqlerrm='Scan or price unavailable'; end;
  h:=begin_imaging_checkout(pid,'Patient',svc,slot,1250050);
  assert (begin_imaging_checkout(pid,'Patient',svc,slot,1250050)).reference=h.reference;
  assert not exists(select from imaging_slots(svc,current_date+2) where starts_at=slot);
  perform set_config('app.uid','00000000-0000-0000-0000-000000000001',true);
  begin
    perform imaging_book(1,svc,'Staff',slot+interval '10 minutes');
    assert false;
  exception when raise_exception then assert sqlerrm='That scan slot is unavailable'; end;
  assert h.expires_at=now()+interval '10 minutes';
  assert (settle_imaging_checkout(h.reference,1250050,'NGN',false)).state='pending';
  assert (begin_imaging_checkout(pid,'Patient',svc,slot,1250050)).reference=h.reference;
  h:=begin_imaging_checkout(pid,'Patient',svc,slot,1250050);
  assert (settle_imaging_checkout(h.reference,100,'NGN',true)).state='review';
  h:=begin_imaging_checkout(pid,'Patient',svc,slot,1250050);
  update imaging_checkouts set expires_at=now() where reference=h.reference;
  assert (settle_imaging_checkout(h.reference,1250050,'NGN',true)).state='review';
  assert not exists(select from imaging_appointments);
  h:=begin_imaging_checkout(pid,'Patient',svc,slot,1250050);
  update imaging_services set price=7000 where id=svc;
  h:=settle_imaging_checkout(h.reference,1250050,'NGN',true);
  assert h.state='completed';
  perform settle_imaging_checkout(h.reference,1250050,'NGN',true);
  assert (select count(*) from imaging_orders)=1;
  assert (select count(*) from imaging_appointments where price=12500.50 and patient_id=pid)=1;
  assert (select count(*) from imaging_transactions where status='Paid' and amount=12500.50)=1;
  assert exists(select from imaging_slots(svc,current_date+2) where starts_at=slot+interval '30 minutes');
  begin
    insert into imaging_blockouts(clinic_id,day,reason) values(1,current_date+2,'Maintenance');
    assert false;
  exception when raise_exception then assert sqlerrm like 'Resolve affected%'; end;
  update imaging_centers set paused=true where clinic_id=1;
  assert exists(select from imaging_directory() where paused);
  assert not exists(select from imaging_slots(svc,current_date+2));
  update imaging_centers set paused=false,expires_at=now() where clinic_id=1;
  assert not exists(select from imaging_directory());
  assert not exists(select from imaging_slots(svc,current_date+2));
  update imaging_centers set expires_at=now()+interval '1 year' where clinic_id=1;
  update imaging_appointments set starts_at=now();
end $$;
set local role authenticated;
do $$ declare k uuid:=(select id from imaging_orders);
  report text:='1/'||k||'/'||gen_random_uuid()||'.pdf';
begin
  begin
    perform imaging_attendance((select id from imaging_appointments),'Checked in',null,'XXXXXX',2);
    assert false;
  exception when raise_exception then assert sqlerrm like 'Check in%'; end;
  perform imaging_attendance((select id from imaging_appointments),'Checked in',null,(select code from imaging_appointments),1);
  perform imaging_advance(k,'Accepted');
  perform imaging_advance(k,'Scan performed');
  perform imaging_advance(k,'Processing');
  begin
   perform imaging_advance(k,'Result ready',report);
   assert false;
  exception when raise_exception then assert sqlerrm like 'Upload%'; end;
end $$;
reset role;
do $$ declare k uuid:=(select id from imaging_orders);
 report text:='1/'||k||'/'||gen_random_uuid()||'.pdf';
begin
 insert into storage.objects values('imaging-results',report,null);
 insert into imaging_private.reports(order_id,version,path,uploader,iv,digest) values(k,1,report,auth.uid(),'fixture','fixture');
 perform imaging_advance(k,'Result ready',report);
end $$;
set local role authenticated;
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin
  assert not has_function_privilege('settle_imaging_checkout(text,bigint,text,boolean)','execute');
  assert not has_function_privilege('begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint,text)','execute');
  assert not exists(select from imaging_appointments);
  assert exists(select from my_imaging_scans() where order_status='Result ready' and report_id is null);
  assert not exists(select from storage.objects);
end $$;
set local app.uid='00000000-0000-0000-0000-000000000001';
select imaging_advance((select id from imaging_orders),'Completed');
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin
  assert not exists(select from storage.objects);
  assert exists(select from my_imaging_scans() where report_id is not null and payment='Paid');
end $$;
set local app.uid='00000000-0000-0000-0000-000000000004';
do $$ begin
  assert not exists(select from my_imaging_scans());
  assert not exists(select from storage.objects);
end $$;
set local app.uid='00000000-0000-0000-0000-000000000001';
select imaging_advance((select id from imaging_orders),'Completed');
set local app.sid='00000000-0000-0000-0000-000000000009';
do $$ begin assert not exists(select from imaging_appointments); end $$;
reset role;
do $$ begin
 assert (select count(*) from imaging_private.audit where action='report_released')=1;
 assert (select count(*) from imaging_private.audit where action='report_uploaded')=1;
 assert (select count(*) from imaging_private.jobs where kind='Result ready')=1;
 assert (select count(*) from imaging_private.jobs where kind='Review')=1;
end $$;
do $$
declare order_key uuid:=(select id from imaging_orders); patient uuid:='00000000-0000-0000-0000-000000000003';
 provider uuid:='00000000-0000-0000-0000-000000000001'; link uuid;
begin
 insert into imaging_private.shares(order_id,version,provider,patient)
 values(order_key,1,provider,patient) returning id into link;
 assert imaging_private.can_read_share(link,order_key,provider);
 assert not imaging_private.can_read_share(link,order_key,patient);
 assert not imaging_private.can_read_share(link,gen_random_uuid(),provider);
 update imaging_private.shares set expires_at=now() where id=link;
 assert not imaging_private.can_read_share(link,order_key,provider);
 update imaging_private.shares set expires_at=now()+interval '7 days',revoked_at=now() where id=link;
 assert not imaging_private.can_read_share(link,order_key,provider);
 update imaging_private.shares set revoked_at=null where id=link;
 update imaging_private.reports set revoked_at=now() where order_id=order_key;
 assert not imaging_private.can_read_share(link,order_key,provider);
 assert not has_function_privilege('authenticated','imaging_private.can_read_share(uuid,uuid,uuid)','execute');
end $$;
rollback;

begin;
set local app.uid='00000000-0000-0000-0000-000000000001';
set local app.sid='00000000-0000-0000-0000-000000000001';
insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround,confirmed)
values(1,'Scan A','CT','Main',100,30,'Same day',true),(1,'Scan B','MRI','Main',200,60,'Same day',true);
do $$
declare
  one uuid:=(select id from imaging_services where name='Scan A');
  two uuid:=(select id from imaging_services where name='Scan B');
  start_time timestamptz:=((current_date+2)+time '11:00') at time zone 'Africa/Lagos';
  a uuid; b uuid; old_code text;
begin
 a:=imaging_book(1,one,'First',start_time);
 assert not exists(select from imaging_slots(two,current_date+2) where starts_at=start_time);
 update imaging_centers set locations='{"Main":{"capacity":2,"buffer":10,"notice":5}}' where clinic_id=1;
 b:=imaging_book(1,two,'Second',start_time);
 begin
   perform imaging_book(1,one,'Third',start_time+interval '39 minutes');
   assert false;
 exception when raise_exception then assert sqlerrm='That scan slot is unavailable';end;
 perform imaging_book(1,one,'Third',start_time+interval '40 minutes');
 select code into old_code from imaging_appointments where id=a;
 perform imaging_book(1,null,null,start_time+interval '2 hours',a,'Requested change');
 assert (select code<>old_code from imaging_appointments where id=a);
 update imaging_appointments set starts_at=now()-interval '14 minutes' where id=a;
 begin perform imaging_attendance(a,'Attended');assert false;
 exception when raise_exception then assert sqlerrm='Outside attendance window';end;
 update imaging_appointments set starts_at=now()-interval '15 minutes' where id=a;
 perform imaging_attendance(a,'Attended');
 begin perform imaging_advance((select id from imaging_orders where appointment_id=a),'Completed');assert false;
 exception when raise_exception then assert sqlerrm='Invalid order transition';end;
 update imaging_appointments set starts_at=now()-interval '48 hours' where id=b;
 perform imaging_attendance(b,'No-show');
 assert (select status='Cancelled' from imaging_orders where appointment_id=b);
 perform imaging_private.plan_notices();
 perform imaging_private.plan_notices();
 assert (select count(*) from imaging_private.jobs where kind='Daily schedule' and clinic_id=1)<=1;
end $$;
rollback;

-- The same visit, order and payment survive a change. Stale passes never mutate it.
begin;
update imaging_centers set policy='{"cutoff_hours":4,"refund_percent":75}' where clinic_id=1;
insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround,confirmed)
 values(1,'Scheduled MRI','MRI','Main',100,30,'Next day',true);
do $$
declare
 svc uuid:=(select id from imaging_services where name='Scheduled MRI');
 pid uuid:='00000000-0000-0000-0000-000000000003';
 t timestamptz:=((current_date+3)+time '10:00') at time zone 'Africa/Lagos';
 h imaging_checkouts; b uuid; pass text; fresh text;
begin
 perform set_config('app.uid','00000000-0000-0000-0000-000000000001',true);
 b:=imaging_book(1,svc,'Walk-in',t+interval '1 hour');
 assert (select policy->>'cutoff_hours' from imaging_appointments where id=b)='4';
 insert into imaging_private.promotions(clinic_id,district,category,starts,ends) values(1,'Ikeja','MRI',current_date-1,current_date+1);
 h:=begin_imaging_checkout(pid,'Patient',svc,t,10000,'promoted');
 assert h.promotion_id is not null and h.source='promoted';
 h:=settle_imaging_checkout(h.reference,10000,'NGN',true);
 b:=h.appointment_id;
 select code into pass from imaging_appointments where id=b;
 update imaging_centers set policy='{}' where clinic_id=1;
 perform set_config('app.uid','00000000-0000-0000-0000-000000000004',true);
 assert not exists(select from imaging_change_slots(b,current_date+3));
 begin perform change_my_imaging_scan(b,pass,'Wrong account','cancel');assert false;
 exception when raise_exception then assert sqlerrm='Booking unavailable'; end;
 perform set_config('app.uid',pid::text,true);
 assert not exists(select from imaging_change_slots(b,current_date+3) where starts_at in (t,t+interval '1 hour'));
 begin perform change_my_imaging_scan(b,pass,'Busy','reschedule',t+interval '1 hour');assert false;
 exception when raise_exception then assert sqlerrm='Choose another available time';end;
 perform change_my_imaging_scan(b,pass,'Requested','reschedule',t+interval '30 minutes');
 select code into fresh from imaging_appointments where id=b;
 assert fresh<>pass;
 assert exists(select from imaging_slots(svc,current_date+3) where starts_at=t);
 assert (select count(*) from imaging_private.jobs where appointment_id=b and kind='24-hour reminder' and not cancelled)=1;
 begin perform change_my_imaging_scan(b,pass,'Old pass','cancel');assert false;
 exception when raise_exception then assert sqlerrm like 'Refresh%';end;
 begin perform change_my_imaging_scan(b,fresh,' ','cancel');assert false;
 exception when raise_exception then assert sqlerrm like 'Enter a reason%';end;
 update imaging_appointments set starts_at=now()+interval '3 hours' where id=b;
 begin perform change_my_imaging_scan(b,fresh,'Late','cancel');assert false;
 exception when raise_exception then assert sqlerrm like '%deadline%';end;
 update imaging_appointments set starts_at=t+interval '30 minutes' where id=b;
 perform change_my_imaging_scan(b,fresh,'Unable to attend','cancel');
 assert exists(select from imaging_orders where appointment_id=b and status='Cancelled');
 assert exists(select from imaging_transactions where appointment_id=b and status='Refund pending' and refund_amount=75);
 assert not exists(select from imaging_private.jobs where appointment_id=b and kind='Attendance overdue' and not cancelled);
 assert not has_function_privilege('anon','change_my_imaging_scan(uuid,text,text,text,timestamptz)','execute');
 assert not has_table_privilege('authenticated','imaging_private.referrals','select');
end $$;
rollback;
