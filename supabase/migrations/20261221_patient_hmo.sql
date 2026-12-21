begin;

-- Return only plans mapped to this patient's booked clinic. Existing consent
-- stays visible for withdrawal even if the plan or network becomes inactive.
create function public.patient_hmo_options(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a public.appointments;
begin
 select b.* into a from public.appointments b join public.profiles p on p.id=b.patient_id
 where b.id=p_booking and p.id=auth.uid() and p.status='active';
 if not found then raise exception 'Appointment unavailable' using errcode='42501'; end if;
 return jsonb_build_object(
 'plans',coalesce((
   select jsonb_agg(jsonb_build_object('id',h.id,'organisation',h.name,'code',m.plan_code,'name',pl.name) order by h.name,pl.name)
   from public.hmo_plan_providers m join public.hmos h on h.id=m.hmo_id and h.is_active
   join public.hmo_plans pl on pl.hmo_id=m.hmo_id and pl.code=m.plan_code
   join public.clinics c on c.id=m.clinic_id and c.is_active
   where m.clinic_id=a.clinic_id and a.status::text in ('confirmed','pending')
 ),'[]'::jsonb),
 'link',(
   select jsonb_build_object('reference',l.reference,'organisation',h.name,'name',pl.name,
     'suffix',l.member_suffix,'outcome',l.outcome)
   from public.hmo_booking_links l join public.hmos h on h.id=l.hmo_id
   join public.hmo_plans pl on pl.hmo_id=l.hmo_id and pl.code=l.plan_code
   where l.appointment_id=a.id and l.patient_id=a.patient_id and l.revoked_at is null
 ));
end $$;

create function public.patient_share_hmo(p_booking uuid,p_hmo bigint,p_plan text,p_suffix text,p_consent boolean)
returns void language plpgsql security definer set search_path='' as $$
declare a public.appointments;
begin
 if p_consent is not true or p_suffix is null or p_suffix !~ '^[a-zA-Z0-9]{4}$' then
   raise exception 'Consent and the last four characters are required';
 end if;
 select b.* into a from public.appointments b
 join public.profiles p on p.id=b.patient_id and p.status='active'
 join public.clinics c on c.id=b.clinic_id and c.is_active
 join public.hmo_plan_providers m on m.clinic_id=c.id and m.hmo_id=p_hmo and m.plan_code=p_plan
 join public.hmos h on h.id=m.hmo_id and h.is_active
 where b.id=p_booking and b.patient_id=auth.uid() and b.status::text in ('confirmed','pending')
 for update of b;
 if not found then raise exception 'Appointment or plan unavailable' using errcode='42501'; end if;
 insert into public.hmo_booking_links as l
 (appointment_id,patient_id,clinic_id,hmo_id,plan_code,member_suffix,consented_at)
 values(a.id,a.patient_id,a.clinic_id,p_hmo,p_plan,upper(p_suffix),now())
 on conflict (appointment_id) do update set
 clinic_id=excluded.clinic_id,hmo_id=excluded.hmo_id,plan_code=excluded.plan_code,
 member_suffix=excluded.member_suffix,reference=excluded.reference,consented_at=now(),
 requested_at=now(),revoked_at=null,outcome='pending',verified_at=null,checked_in_at=null,wait_minutes=null,rating=null
 where l.patient_id=auth.uid() and l.revoked_at is not null;
 if not found then raise exception 'Already shared. Refresh before changing consent'; end if;
end $$;

create function public.patient_revoke_hmo(p_booking uuid,p_reference uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.hmo_booking_links l set revoked_at=now()
 where l.appointment_id=p_booking and l.reference=p_reference and l.patient_id=auth.uid()
 and l.revoked_at is null and exists(select from public.appointments a where a.id=p_booking and a.patient_id=auth.uid());
 if not found then raise exception 'Sharing record unavailable' using errcode='42501'; end if;
end $$;

revoke all on function public.patient_hmo_options(uuid),public.patient_share_hmo(uuid,bigint,text,text,boolean),
 public.patient_revoke_hmo(uuid,uuid) from public,anon,authenticated;
grant execute on function public.patient_hmo_options(uuid),public.patient_share_hmo(uuid,bigint,text,text,boolean),
 public.patient_revoke_hmo(uuid,uuid) to authenticated;
commit;
