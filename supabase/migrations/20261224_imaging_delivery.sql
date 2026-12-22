-- Reuse the shared delivery token and project URL in Supabase Vault.
begin;
-- Generate keys inside Supabase, never in a browser or a checked-in environment file.
do $keys$
declare secret_name text;
begin
 foreach secret_name in array array['healthprovida_imaging_report_v1','healthprovida_imaging_otp_v1'] loop
  if not exists(select from vault.secrets where name=secret_name) then
   perform vault.create_secret(encode(extensions.gen_random_bytes(32),'base64'),secret_name);
  end if;
 end loop;
end $keys$;
create function imaging_private.plan_notices() returns void language plpgsql set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Africa/Lagos';
begin
 insert into imaging_private.jobs(key,clinic_id,recipient,kind)
 select kind||'/'||i.clinic_id||'/'||local_now::date,i.clinic_id,p.email,kind
 from public.imaging_centers i join public.clinics c on c.id=i.clinic_id join public.profiles p on p.id=c.owner_id
 cross join lateral (values
  ('Confirm availability',extract(isodow from local_now)=1 and local_now::time>='07:00'),
  ('Daily schedule',i.schedule_time<=local_now::time),
  ('Annual renewal',(i.expires_at at time zone 'Africa/Lagos')::date-local_now::date in (60,30)),
  ('Confirm prices',extract(isodow from local_now)=1 and exists(select from public.imaging_services s
    where s.clinic_id=i.clinic_id and s.active and s.price_checked_at<now()-interval '90 days'))
 ) d(kind,send_now) where d.send_now and i.lifecycle='Verified' and i.expires_at>now() and p.email is not null on conflict do nothing;
 update public.clinics c set is_active=false from public.imaging_centers i
 where i.clinic_id=c.id and i.lifecycle='Verified' and i.expires_at<=now() and c.is_active;
 insert into public.imaging_tickets(clinic_id,user_id,category,subject,description)
 select j.clinic_id,c.owner_id,'Booking issue','Attendance overdue',j.appointment_id::text
 from imaging_private.jobs j join public.clinics c on c.id=j.clinic_id
 join public.imaging_appointments a on a.id=j.appointment_id
 where j.kind='Attendance overdue' and j.due<now() and not j.cancelled and j.attempts=0 and a.status in ('Confirmed','Rescheduled','Checked in')
 and not exists(select from public.imaging_tickets t where t.clinic_id=c.id and t.subject='Attendance overdue' and t.description=j.appointment_id::text);
end $$;
create function imaging_private.refund_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('Refund pending','Refunded') and old.status<>new.status then
 insert into imaging_private.jobs(key,clinic_id,appointment_id,recipient,kind)
 select new.id||'/'||new.status,new.clinic_id,new.appointment_id,p.email,new.status from public.imaging_appointments a
 join public.profiles p on p.id=a.patient_id where a.id=new.appointment_id and p.email is not null on conflict do nothing;
 end if;
 return new;
end $$;
create trigger imaging_refund_notice after update of status on imaging_transactions for each row execute function imaging_private.refund_notice();
select cron.schedule('healthprovida-imaging-email','* * * * *',$job$
 select net.http_post(url:=rtrim(base.decrypted_secret,'/')||'/functions/v1/imaging-delivery',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token.decrypted_secret),body:='{}'::jsonb)
 from vault.decrypted_secrets base,vault.decrypted_secrets token
 where base.name='healthprovida_supabase_url' and token.name='healthprovida_delivery_token'
$job$);
commit;
