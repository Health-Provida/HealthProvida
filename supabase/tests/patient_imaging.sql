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
  exception when raise_exception then assert sqlerrm='That scan slot is held for payment'; end;
  assert (settle_imaging_checkout(h.reference,1250050,'NGN',false)).state='failed';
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
  update imaging_appointments set starts_at=now();
end $$;
set local role authenticated;
do $$ declare k uuid:=(select id from imaging_orders);
  report text:='1/'||k||'/'||gen_random_uuid()||'.pdf';
begin
  perform imaging_attendance((select id from imaging_appointments),'Checked in');
  perform imaging_advance(k,'Accepted');
  perform imaging_advance(k,'Scan performed');
  perform imaging_advance(k,'Processing');
  insert into storage.objects values('imaging-results',report,auth.uid()::text);
  perform imaging_advance(k,'Result ready',report);
end $$;
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin
  assert not has_function_privilege('settle_imaging_checkout(text,bigint,text,boolean)','execute');
  assert not has_function_privilege('begin_imaging_checkout(uuid,text,uuid,timestamptz,bigint)','execute');
  assert not exists(select from imaging_appointments);
  assert exists(select from my_imaging_scans() where order_status='Result ready' and result_path is null);
  assert not exists(select from storage.objects);
end $$;
set local app.uid='00000000-0000-0000-0000-000000000001';
select imaging_advance((select id from imaging_orders),'Completed');
set local app.uid='00000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from storage.objects)=1;
  assert exists(select from my_imaging_scans() where result_path is not null and payment='Paid');
end $$;
set local app.uid='00000000-0000-0000-0000-000000000004';
do $$ begin
  assert not exists(select from my_imaging_scans());
  assert not exists(select from storage.objects);
end $$;
rollback;
