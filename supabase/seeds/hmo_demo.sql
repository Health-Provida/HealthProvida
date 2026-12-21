-- Run only for a dedicated demo user with a new test HMO.
-- The caller sets demo.user_id and demo.hmo_id inside a transaction.
do $$
declare
  staff uuid := current_setting('demo.user_id')::uuid;
  org bigint := current_setting('demo.hmo_id')::bigint;
  clinic bigint;
  i integer;
  clinics bigint[] := '{}';
  appt uuid;
  d date;
  ts timestamptz;
  plan text;
  outcome text;
  attended boolean;
begin
  if not exists(select from hmo_staff s join hmos h on h.id=s.hmo_id
      where s.user_id=staff and h.id=org and h.name='HealthProvida Sandbox HMO')
      or exists(select from hmo_plans where hmo_id=org) then
    raise exception 'Expected an empty sandbox organisation';
  end if;
  insert into hmo_plans values
    (org,'DEMO-01','Essential Care',null),
    (org,'DEMO-02','Standard Care','Outpatient visits and routine diagnostics at mapped facilities.'),
    (org,'DEMO-03','Premium Care','Specialist consultations, outpatient care and diagnostic services.');
  for i in 1..6 loop
    insert into clinics(practitioner_name,practice_type,practitioner_category,city,state,address,phone,is_active)
    values ('[Demo] '||(array['Cedarview Hospital','Oakwell Clinic','PrimePath Diagnostics','Northfield Hospital','Greenhaven Clinic','Jabi Diagnostics'])[i],
      'Private',(array['Hospital','Clinic','Diagnostic Center'])[1+(i-1)%3]::practitioner_type,
      (array['Wuse II','Garki','Utako','Maitama','Kubwa','Jabi'])[i],'FCT','Example Street, Abuja','',true)
    returning id into clinic;
    clinics:=array_append(clinics,clinic);
    insert into clinic_hmos(clinic_id,hmo_id) values(clinic,org);
    insert into clinic_specialties(clinic_id,specialty) values(clinic,case when i%3=0 then 'Diagnostics' else 'General Practice' end);
    insert into hmo_plan_providers select org,code,clinic from hmo_plans
      where hmo_id=org and (code='DEMO-03' or (code='DEMO-02' and i<=5) or i<=3);
  end loop;
  for j in 0..111 loop
    i:=1+(j*5+j/6)%6;
    clinic:=clinics[i];
    plan:=case when i<=3 and j%2=0 then 'DEMO-01' when i<=5 and j%3<>0 then 'DEMO-02' else 'DEMO-03' end;
    d:=(now() at time zone 'Africa/Lagos')::date+3-j/3;
    ts:=(d+time '09:00'+(j%3)*interval '2 hours') at time zone 'Africa/Lagos';
    outcome:=case when j%7=0 then 'not_verified' when j%5=0 or j<6 then 'pending' else 'verified' end;
    attended:=ts<now()-interval '2 hours' and j%9<>0 and j%7<>0;
    insert into appointments(patient_id,clinic_id,appointment_date,appointment_time,status,created_at,updated_at)
    values(staff,clinic,d,(ts at time zone 'Africa/Lagos')::time,
      (case when attended then 'completed' when ts>=now()-interval '2 hours' then 'pending'
      when j%7=0 then 'cancelled' else 'no_show' end)::appointment_status,
      ts-interval '5 days',least(ts+interval '1 hour',now())) returning id into appt;
    insert into hmo_booking_links(appointment_id,patient_id,clinic_id,hmo_id,plan_code,member_suffix,
      consented_at,requested_at,outcome,verified_at,checked_in_at,wait_minutes,rating)
    values(appt,staff,clinic,org,plan,(1024+j%41)::text,ts-interval '5 days',ts-interval '4 days',
      outcome,case when outcome<>'pending' then ts-interval '90 hours' end,
      case when attended then ts-interval '5 minutes' end,case when attended then 6+j%26 end,
      case when attended then 5-j%3 end);
  end loop;
end $$;
