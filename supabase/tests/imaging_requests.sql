-- One transaction on the isolated PGlite fixture. Exercise both paths on the same resources.
begin;
create or replace function public.has_admin_write() returns boolean language sql stable as $$
  select auth.uid()='00000000-0000-0000-0000-000000000002'::uuid
$$;
insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround,confirmed,booking_mode)
 values(1,'Brain MRI','MRI','Main',100,45,'1 day',true,'request'),
       (1,'X-ray','X-ray','Main',100,30,'1 day',true,'instant'),
       (2,'Brain MRI','MRI','Other',105,45,'1 day',true,'instant');
do $$
declare
  hours jsonb:='{"1":{"open":"09:00","close":"17:00"},"2":{"open":"09:00","close":"17:00"}}';
  owner_id uuid:='00000000-0000-0000-0000-000000000001';
  admin_id uuid:='00000000-0000-0000-0000-000000000002';
  pid uuid:='00000000-0000-0000-0000-000000000003';
  desk uuid:='00000000-0000-0000-0000-000000000004';
  svc uuid:=(select id from imaging_services where booking_mode='request');
  live uuid:=(select id from imaging_services where name='X-ray');
  d date:=(now() at time zone 'Africa/Lagos')::date+2;
  t timestamptz:=(d+time '10:00') at time zone 'Africa/Lagos';
  r uuid; other uuid; h imaging_checkouts;
begin
  assert imaging_private.reply_deadline(hours,'2026-12-21 16:30+01',60)='2026-12-22 09:30+01'::timestamptz;
  assert imaging_private.reply_deadline(hours,'2026-12-21 16:30+01',120)='2026-12-22 10:30+01'::timestamptz;
  assert imaging_private.reply_deadline(hours,'2026-12-20 16:30+01',120)='2026-12-21 11:00+01'::timestamptz;
  assert not has_function_privilege('anon','request_imaging_scan(uuid,text,date,text,text,bigint,text)','execute');
  assert not has_function_privilege('authenticated','begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint,text,uuid)','execute');
  assert not has_table_privilege('authenticated','imaging_private.scan_requests','select');
  assert (select booking_mode='request' and next_available is null and reply_by is not null from imaging_directory() where service_id=svc);
  assert not exists(select from imaging_slots(svc,d));
  assert exists(select from imaging_slots(live,d));

  perform set_config('app.uid',pid::text,true);
  r:=request_imaging_scan(svc,'Test',d,'Morning','Afternoon',10000);
  assert (select count(*) from imaging_requests())=1;
  assert not exists(select from imaging_orders);
  assert not exists(select from imaging_checkouts);
  assert exists(select from imaging_private.jobs where kind='New booking request' and recipient='1@example.invalid');
  begin
    perform begin_imaging_checkout(pid,'Test',svc,t,10000);
    assert false;
  exception when raise_exception then assert sqlerrm='Scan or price unavailable'; end;
  perform set_config('app.uid',admin_id::text,true);
  assert not exists(select from imaging_requests(1));
  assert not exists(select from imaging_requests());
  begin perform respond_imaging_request(r,'Accepted',t); assert false;
  exception when raise_exception then assert sqlerrm='Booking access required'; end;

  perform set_config('app.uid',owner_id::text,true);
  perform imaging_add_staff(1,'4@example.invalid','Front Desk');
  update imaging_staff set location='Other' where user_id=desk;
  perform set_config('app.uid',desk::text,true);
  assert not exists(select from imaging_requests(1));
  update imaging_staff set location='Main' where user_id=desk;
  assert (select count(*) from imaging_requests(1))=1;
  begin perform respond_imaging_request(r,'Accepted',t+interval '1 day'); assert false;
  exception when raise_exception then assert sqlerrm like 'Outside%'; end;
  insert into imaging_blockouts(clinic_id,day,reason) values(1,d+1,'Maintenance');
  begin perform respond_imaging_request(r,'Proposed',t+interval '1 day'); assert false;
  exception when raise_exception then assert sqlerrm like 'Scan unavailable%'; end;

  update imaging_private.scan_requests set escalate_at=now() where id=r;
  perform imaging_private.tick_requests();
  perform imaging_private.tick_requests();
  assert (select count(*) from imaging_private.events where event='request_escalated')=1;
  assert not exists(select from imaging_request_escalations());
  perform set_config('app.uid',admin_id::text,true);
  assert (select count(*) from imaging_request_escalations())=1;
  perform follow_up_imaging_request(r);
  assert exists(select from imaging_private.jobs where kind='Booking request reminder');
  perform set_config('app.uid',desk::text,true);
  perform respond_imaging_request(r,'Proposed',t+interval '7 hours');
  begin perform respond_imaging_request(r,'Accepted',t); assert false;
  exception when raise_exception then assert sqlerrm like 'Request already%'; end;
  update imaging_private.scan_requests set reply_by=now() where id=r;
  perform imaging_private.tick_requests();
  assert (select status='Proposed' from imaging_private.scan_requests where id=r);
  perform set_config('app.uid',pid::text,true);
  perform decide_imaging_request(r,false);
  assert (select status='Withdrawn' from imaging_private.scan_requests where id=r);
  r:=request_imaging_scan(svc,'Test',d,'Morning',null,10000);
  update imaging_private.scan_requests set escalate_at=now(),reply_by=now() where id=r;
  perform imaging_private.tick_requests();
  perform imaging_private.tick_requests();
  assert (select count(*) from imaging_private.jobs where kind='Request expired')=1;
  assert exists(select from imaging_requests() j where j->>'status'='Expired' and jsonb_array_length(j->'alternatives')=1);
  perform set_config('app.uid',owner_id::text,true);
  begin perform respond_imaging_request(r,'Accepted',t); assert false;
  exception when raise_exception then assert sqlerrm like 'Request already%'; end;
  perform set_config('app.uid',pid::text,true);
  r:=request_imaging_scan(svc,'Test',d,'Morning',null,10000);
  other:=request_imaging_scan(svc,'Test',d+2,'Morning',null,10000);
  perform set_config('app.uid',owner_id::text,true);
  perform respond_imaging_request(other,'Declined',null,'Equipment unavailable');
  perform respond_imaging_request(r,'Accepted',t);
  begin perform begin_imaging_checkout(desk,'Wrong patient',svc,t,10000,'directory',r); assert false;
  exception when raise_exception then assert sqlerrm like 'Scan or price%'; end;
  h:=begin_imaging_checkout(pid,'Test',svc,t,10000,'directory',r);
  assert h.expires_at=now()+interval '10 minutes';
  assert not exists(select from imaging_slots(live,d) where starts_at=t+interval '30 minutes');
  assert (settle_imaging_checkout(h.reference,10000,'NGN',true)).state='completed';
  perform settle_imaging_checkout(h.reference,10000,'NGN',true);
  assert (select status='Booked' from imaging_private.scan_requests where id=r);
  assert (select count(*) from imaging_orders)=1;
  assert (select count(*) from imaging_appointments)=1;
end $$;
rollback;
