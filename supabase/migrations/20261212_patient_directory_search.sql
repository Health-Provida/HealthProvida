-- Published service/practitioner combinations for the patient directory.
alter table public.clinics add column if not exists search_offerings jsonb not null default '[]'
  check (jsonb_typeof(search_offerings) = 'array');
alter table public.appointment_slots add column if not exists search_offering_key text;
alter table public.clinics add column if not exists search_closed_dates date[] not null default '{}';
create index if not exists search_free_slots on public.appointment_slots(clinic_id, slot_date, slot_time) where not is_booked;

-- PostgREST computed field. Only publish clinic-level aggregates. Count a
-- conversation once, after its first patient message has had 24h to mature.
create index if not exists directory_message_times on public.messages(conversation_id,sender_type,created_at);
create or replace function public.search_signals(public.clinics) returns jsonb
language sql stable security definer set search_path = '' as $$
  with requests as (
    select c.id, min(m.created_at) as opened
    from public.conversations c join public.messages m on m.conversation_id=c.id
    where c.clinic_id=$1.id and m.sender_type='patient'
    group by c.id
    having min(m.created_at) between now()-interval '90 days' and now()-interval '24 hours'
  ), responses as (
    select count(*) as total, count(*) filter (where exists (
      select 1 from public.messages m where m.conversation_id=r.id and m.sender_type='provider'
      and m.created_at between r.opened and r.opened+interval '24 hours'
    )) as timely from requests r
  ), quality as (
    select count(*) as reviews, avg(rating) as rating from public.reviews where clinic_id=$1.id and is_verified
  )
  select jsonb_build_object('requests',total,'responded',timely,'reviews',reviews,'rating',rating)
  from responses,quality where exists(select 1 from public.clinics c where c.id=$1.id and c.is_active)
$$;
revoke all on function public.search_signals(public.clinics) from public;
grant execute on function public.search_signals(public.clinics) to anon, authenticated;

-- Offer only active tests at a linked collection site, using checkout's
-- patient price. Existing booking logic accepts any free clinic slot for them.
create or replace function public.search_lab_offerings(public.clinics) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', 'lab-' || t.id, 'name', t.name, 'specialties', jsonb_build_array(t.category),
    'price', t.hp_price, 'home', t.home_collection, 'acceptsClinicSlots', true
  ) order by t.id), '[]'::jsonb)
  from public.clinic_lab_partners p join public.lab_test_catalog t on p.lab_id=t.lab_id
  join public.lab_organizations l on l.id=t.lab_id
  where p.clinic_id=$1.id and t.is_active and l.is_active
$$;

create table if not exists public.patient_search_config (
  version integer primary key,
  filters jsonb not null check (jsonb_typeof(filters) = 'array')
);
alter table public.patient_search_config enable row level security;
grant select on public.patient_search_config to anon, authenticated;
revoke insert, update, delete on public.patient_search_config from anon, authenticated;
drop policy if exists "Read patient filter config" on public.patient_search_config;
create policy "Read patient filter config" on public.patient_search_config for select using (true);
insert into public.patient_search_config(version, filters)
values (1, '[{"key":"area","label":"Area","source":"districts"},{"key":"radius","label":"Distance","options":[{"value":"5","label":"Within 5 km"},{"value":"10","label":"Within 10 km"},{"value":"15","label":"Within 15 km"},{"value":"20","label":"Within 20 km"}]},{"key":"open","label":"Opening hours","options":[{"value":"now","label":"Open now"}]},{"key":"when","label":"Availability","options":[{"value":"today","label":"Available today"},{"value":"week","label":"Available this week"}]},{"key":"price","label":"Price range","options":[{"value":"low","label":"Up to ₦10,000","min":0,"max":10000},{"value":"mid","label":"₦10,001–₦30,000","min":10000.01,"max":30000},{"value":"high","label":"Above ₦30,000","min":30000.01}]},{"key":"gender","label":"Provider gender","source":"gender"},{"key":"language","label":"Language","source":"language"},{"key":"hmo","label":"HMO accepted (all selected)","source":"hmo","multi":true},{"key":"type","label":"Provider type","source":"type","multi":true},{"key":"home","label":"Sample collection","options":[{"value":"yes","label":"Home sample collection"}]},{"key":"specialty","label":"Specialty","source":"specialty","multi":true},{"key":"rating","label":"Minimum rating","options":[{"value":"3","label":"3+ stars"},{"value":"3.5","label":"3.5+ stars"},{"value":"4","label":"4+ stars"},{"value":"4.5","label":"4.5+ stars"}]}]'::jsonb) on conflict do nothing;
