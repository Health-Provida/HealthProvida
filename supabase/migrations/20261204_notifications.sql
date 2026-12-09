begin;
create table notification_outbox (
 id bigint generated always as identity primary key, event_key text not null, channel text not null check(channel in ('email','sms')),
 recipient text not null, subject text not null, message text not null, appointment_id uuid references appointments on delete cascade,
 scheduled_for timestamp, attempts int not null default 0, available_at timestamptz not null default now(),
 lease uuid, sent_at timestamptz, unique(event_key,channel)
);
alter table notification_outbox enable row level security;
revoke all on notification_outbox from public,authenticated,anon;
grant all on notification_outbox to service_role;
create function queue_notice(k text,email_address text,phone_number text,title text,body text,appt uuid default null, scheduled timestamp default null)
returns void language sql set search_path=public as $$
 insert into notification_outbox(event_key,channel,recipient,subject,message,appointment_id,scheduled_for)
 select k,c,r,title,body,appt,scheduled from (values ('email',email_address),('sms',phone_number)) as channels(c,r)
 where nullif(trim(r),'') is not null on conflict(event_key,channel) do nothing
$$;
create function queue_booking_notice(a appointments,kind text) returns void language plpgsql set search_path=public as $$
declare p profiles; clinic_name text; title text; event_id text;
begin
 select * into strict p from profiles where id=a.patient_id;
 select practitioner_name into clinic_name from clinics where id=a.clinic_id;
 title:=case when kind='confirmed' then 'Booking confirmation' else 'Appointment reminder ('||kind||')' end;
 event_id:=concat(a.id,'/',kind,'/',a.appointment_date,'/',a.appointment_time);
 perform queue_notice(event_id,p.email,p.phone,title,concat(title,': ',clinic_name,' on ',a.appointment_date,' at ',to_char(a.appointment_time,'HH24:MI'),' WAT. Reference ',coalesce(a.transaction_id,a.id::text)),a.id,a.appointment_date+a.appointment_time);
end $$;
create function notify_booking_change() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status='confirmed' and (tg_op='INSERT' or old.status is distinct from new.status or
 (old.appointment_date,old.appointment_time) is distinct from (new.appointment_date,new.appointment_time))
 then perform queue_booking_notice(new,'confirmed'); end if;
 return new;
end $$;
create trigger notification_booking after insert or update of status,appointment_date,appointment_time on appointments for each row execute function notify_booking_change();
create function notify_result_ready() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles;
begin
 if new.status='published' and old.status is distinct from new.status then
 select * into strict p from profiles where id=new.patient_id;
 perform queue_notice('lab-result/'||new.id,p.email,p.phone,'Lab report available','Your report is ready. Sign in to HealthProvida and open Results to view it.');
 end if; return new;
end $$;
create trigger notification_lab after update of status on lab_results for each row execute function notify_result_ready();
create function notify_application_change() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status then perform queue_notice(concat('application/',new.id,'/',new.status,'/',clock_timestamp()),new.email,null,
 'Provider application update','Your HealthProvida application status is now '||new.status::text||'.'); end if;
 return new;
end $$;
create trigger notification_application after update of status on provider_applications for each row execute function notify_application_change();
create function enqueue_booking_reminders() returns void language sql set search_path=public as $$
 select queue_booking_notice(a,w.kind) from appointments a cross join
 (values ('24h',interval '23 hours',interval '25 hours'),('2h',interval '90 minutes',interval '150 minutes')) as w(kind,lo,hi)
 where a.status='confirmed' and ((a.appointment_date+a.appointment_time) at time zone 'Africa/Lagos')-now() between w.lo and w.hi
$$;
create function claim_notices() returns setof notification_outbox language sql set search_path=public as $$
 with batch as (select n.id from notification_outbox n where sent_at is null and attempts<8 and available_at<=now()
 and (appointment_id is null or exists(select from appointments a where a.id=n.appointment_id and a.status='confirmed'
 and a.appointment_date+a.appointment_time=n.scheduled_for and (n.scheduled_for at time zone 'Africa/Lagos')>now()))
 order by n.id limit 20 for update skip locked)
 update notification_outbox n set lease=gen_random_uuid(),attempts=attempts+1,available_at=now()+interval '10 minutes'
 from batch where n.id=batch.id returning n.*
$$;
revoke all on function queue_notice(text,text,text,text,text,uuid,timestamp),queue_booking_notice(appointments,text),enqueue_booking_reminders(),claim_notices() from public,authenticated,anon;
grant execute on function enqueue_booking_reminders(),claim_notices() to service_role;
commit;
