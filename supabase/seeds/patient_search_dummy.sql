-- Optional data for the existing dummy hospital directory only.
update public.clinics c set search_offerings = seed.offerings
from jsonb_to_recordset('[{"clinic":"Bethel Dental Clinic","offerings":[{"key":"dental","name":"Dental consultation","specialties":["Dentistry"],"price":9000,"gender":"Female","languages":["English","Hausa"]}]},{"clinic":"Nisa Premier Hospital","offerings":[{"key":"scan","name":"Obstetric ultrasound","specialties":["Obstetrics"],"price":18000,"gender":"Female","languages":["English","Hausa"]},{"key":"blood","name":"Blood test","specialties":["Laboratory"],"price":5000,"gender":"Male","languages":["English"],"home":true}]},{"clinic":"Wellington Clinics","offerings":[{"key":"general","name":"General consultation","specialties":["Family Medicine"],"price":12000,"gender":"Male","languages":["English","Yoruba"]}]}]'::jsonb)
as seed(clinic text, offerings jsonb)
where c.id in (1,11,15) and c.practitioner_name = seed.clinic
  and c.is_active and c.search_offerings = '[]'::jsonb;

-- Four half-hour appointments per open day, including the last two.
-- Derive the schedule from Lagos wall time, including overnight shifts.
with clock as (
  select now() at time zone 'Africa/Lagos' as local_now
), shifts as (
  select c.id, c.search_closed_dates, c.search_offerings, local_now,
    local_now::date + n + h.open_time as starts,
    local_now::date + n + h.close_time
      + case when h.close_time <= h.open_time then interval '1 day' else interval '0' end as ends
  from public.clinics c
  join public.clinic_operating_hours h on h.clinic_id = c.id
  cross join clock cross join generate_series(0,13) n
  where c.id in (1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,39,40,41,42)
    and c.is_active and h.is_open and h.open_time is not null and h.close_time is not null
    and h.day::text = to_char(local_now::date + n,'FMDay')
), candidates as (
  select distinct id, slot, search_offerings
  from shifts cross join lateral (values (starts), (starts + interval '30 minutes'),
    (ends - interval '60 minutes'), (ends - interval '30 minutes')) t(slot)
  where slot > local_now and slot >= starts and slot + interval '30 minutes' <= ends
    and not (slot::date = any(search_closed_dates))
), planned as (
  select id, slot, search_offerings -> (((row_number() over (partition by id, slot::date order by slot) - 1)
    % nullif(jsonb_array_length(search_offerings),0))::int) ->> 'key' as offering
  from candidates
), added as (
  insert into public.appointment_slots(clinic_id,slot_date,slot_time,duration_minutes,is_booked,search_offering_key)
  select id,slot::date,slot::time,30,false,offering from planned
  on conflict (clinic_id,slot_date,slot_time) do nothing
  returning clinic_id,slot_date
)
select count(*) as inserted, count(distinct clinic_id) as clinics,
  min(slot_date) as first_day, max(slot_date) as last_day from added;
