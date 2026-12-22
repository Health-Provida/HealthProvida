-- Isolated fixture only, see imaging-center.test.cjs. Rolls back all test writes.
begin;
set local role authenticated;
set local app.uid='00000000-0000-0000-0000-000000000001';
insert into imaging_tickets(clinic_id,category,subject,description) values(1,'Other','Test','Help');
select imaging_add_staff(1,'3@example.invalid','Front Desk');
select imaging_add_staff(1,'4@example.invalid','Imaging Staff');
update imaging_staff set location='Main';
insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround)
 values(1,'Test service','MRI','Main',100,30,'One day');
do $$
declare
  svc uuid:=(select id from imaging_services);
  slot timestamptz:=((now() at time zone 'Africa/Lagos')::date + time '10:00' + interval '1 day') at time zone 'Africa/Lagos';
  booking uuid;
begin
  assert (select count(*) from imaging_centers)=1;
  booking:=imaging_book(1,svc,'Test',slot);
  assert (select count(*) from imaging_orders)=1;
  begin
    perform imaging_book(1,svc,'Conflict',slot+interval '10 minutes');
    assert false;
  exception when raise_exception then assert sqlerrm='That scan slot is unavailable'; end;
  perform imaging_book(1,null,null,slot+interval '1 hour',booking,'New time');
  perform imaging_assign((select id from imaging_orders),(select id from imaging_staff where role='Imaging Staff'));
  begin
    perform imaging_attendance(booking,'Attended');
    assert false;
  exception when raise_exception then assert sqlerrm='Outside attendance window'; end;
  perform imaging_book(1,svc,'Cancel',slot);
  perform imaging_attendance((select id from imaging_appointments where patient='Cancel'),'Cancelled','Test');
  assert exists(select from imaging_orders where status='Cancelled');
end $$;

set local app.uid='00000000-0000-0000-0000-000000000002';
do $$ begin
  assert not exists(select from imaging_appointments);
  assert not exists(select from imaging_notices);
  assert not exists(select from imaging_orders);
  begin
    perform imaging_book(1,null,'Test',now());
    assert false;
  exception when raise_exception then assert sqlerrm='Booking access required'; end;
end $$;
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin
  assert exists(select from imaging_appointments);
  assert not exists(select from imaging_orders);
  begin
    update imaging_services set price=1;
    assert not found;
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin assert exists(select from contact_messages where sender_type='provider'); end $$;
update imaging_appointments set starts_at=now()-interval '30 minutes', status='Checked in' where patient='Test';
set local role authenticated;
set local app.uid='00000000-0000-0000-0000-000000000004';
do $$
declare
  k uuid:=(select id from imaging_orders where status='New');
  report text:='1/'||k||'/'||gen_random_uuid()||'.pdf';
begin
  begin
    perform imaging_advance(k,'Completed');
    assert false;
  exception when raise_exception then assert sqlerrm='Invalid order transition'; end;
  perform imaging_advance(k,'Accepted');
  perform imaging_advance(k,'Scan performed');
  perform imaging_advance(k,'Processing');
  begin
    perform imaging_advance(k,'Result ready',report);
    assert false;
  exception when raise_exception then assert sqlerrm='Upload the report for this order first'; end;
  begin
    insert into storage.objects values('imaging-results',report,auth.uid()::text);
    assert false;
  exception when insufficient_privilege then null; end;
end $$;
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin assert not exists(select from storage.objects); end $$;
rollback;
