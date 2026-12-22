-- Authenticated RPCs are the only browser entry points to clinical records.
begin;
create schema lab_private;
revoke all on schema lab_private from public,anon,authenticated;
revoke all on lab_orders,lab_order_tests,lab_samples,lab_results,lab_result_rows,lab_staff,
 lab_test_catalog,lab_branches,lab_operating_hours,lab_organizations,lab_activity_log,lab_applications,
 lab_notifications,legacy_report_objects from public,anon,authenticated;
revoke update(status) on lab_applications from authenticated;
revoke all on function log_lab_activity,save_lab_report from public,anon,authenticated;
drop policy if exists "Lab results: lab staff write" on storage.objects;
drop policy if exists "Lab results: patient read own" on storage.objects;
drop policy if exists discard_unpublished_pdf on storage.objects;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('lab-private','lab-private',false,11000000,array['application/octet-stream']) on conflict do nothing;

create table lab_private.sessions(actor uuid,session_id uuid,last_active timestamptz default now(),primary key(actor,session_id));
alter table lab_staff add column branch_id bigint references lab_branches;
alter table lab_organizations add column expires_at timestamptz default now()+interval '12 months',
 add column lifecycle text not null default 'Verified',add column digest_time time default '07:00';
alter table lab_branches add column hours jsonb not null default '{}';
update lab_branches b set hours=coalesce((select jsonb_object_agg(
 array_position(array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],day)::text,
 jsonb_build_object('open',open_time,'close',close_time)) from lab_operating_hours where lab_id=b.lab_id and is_open),'{}');
update lab_staff s set branch_id=(select min(id) from lab_branches where lab_id=s.lab_id)
 where (select count(*) from lab_branches where lab_id=s.lab_id)=1;

create function lab_private.active() returns boolean language sql stable as $$
 select exists(select from lab_private.sessions s join public.profiles p on p.id=s.actor
 where s.actor=auth.uid() and s.session_id=(auth.jwt()->>'session_id')::uuid
 and s.last_active>now()-interval '12 hours' and p.status='active')
$$;
create function lab_private.visible(l public.lab_organizations) returns boolean language sql stable as $$
 select l.is_active and l.is_verified and l.lifecycle='Verified' and l.expires_at>now()
$$;
create function lab_private.member(org bigint,branch bigint default null,owner_only boolean default false)
 returns boolean language sql stable set search_path=public,pg_temp as $$
 select lab_private.active() and exists(select from lab_staff s join lab_organizations l on l.id=s.lab_id
 where l.id=org and s.user_id=auth.uid() and s.is_active and l.is_active and l.is_verified and l.lifecycle='Verified'
 and (l.owner_id=auth.uid() or (not owner_only and s.branch_id is not null and (branch is null or branch=s.branch_id)
 and exists(select from lab_branches b where b.lab_id=l.id and b.id=s.branch_id and b.is_active))))
$$;
create function public.lab_badge() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from lab_staff s join lab_organizations l on l.id=s.lab_id join profiles p on p.id=s.user_id
 where s.user_id=auth.uid() and s.is_active and p.status='active' and lab_private.visible(l)
 and (l.owner_id=auth.uid() or exists(select from lab_branches b where b.id=s.branch_id and b.lab_id=l.id and b.is_active)))
$$;
create function public.lab_identity() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('verified',lab_private.active(),'membership',(
 select jsonb_build_object('labId',l.id::text,'role',s.role,'owner',l.owner_id=auth.uid(),'name',l.name,
 'phone',l.phone,'expires',l.expires_at,'branches',(select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,
 'address',b.address,'hours',b.hours) order by id) from lab_branches b where b.lab_id=l.id and b.is_active
 and lab_private.member(l.id,b.id))) from lab_staff s join lab_organizations l on l.id=s.lab_id
 where s.user_id=auth.uid() and lab_private.member(l.id) order by (l.owner_id=auth.uid()) desc,s.id limit 1))
$$;

create table lab_private.jobs(key text primary key,recipient text not null,kind text not null,route text not null,
 due timestamptz default now(),lease_until timestamptz,sent timestamptz,attempts int default 0,failed_at timestamptz,
 cancelled boolean default false,order_id bigint,detail text);
create function lab_private.notify(k text,mail text,subject text,link text,oid bigint default null,
 scheduled timestamptz default now(),detail text default null) returns void language sql as $$
 insert into lab_private.jobs(key,recipient,kind,route,order_id,due,detail)
 select k,mail,subject,link,oid,scheduled,detail where mail is not null on conflict do nothing
$$;
create table lab_private.events(event text,subject uuid,org bigint,stamp timestamptz default now(),primary key(event,subject));
create table lab_private.config(id int primary key,checklist text[] not null,agreements jsonb not null);
insert into lab_private.config values(1,array['Regulator licence','Owner identity','Registration certificate','Laboratory photo','Rate sheet'],
 '{"Terms of service":"1.0","Fees":"1.0","Data processing agreement":"1.0"}');
create table lab_private.documents(id uuid primary key default gen_random_uuid(),actor uuid not null,label text not null,
 path text unique not null, mime text not null,iv text not null,created_at timestamptz default now());
create table lab_private.drafts(actor uuid primary key,form jsonb not null,step int default 0,saved timestamptz default now());
create table lab_private.invites(email text primary key,form jsonb not null,officer uuid not null);
alter table lab_applications add column stage text not null default 'Submitted', add column reason text,
 add column evidence jsonb default '{}',add column agreements jsonb default '{}',add column signed_at timestamptz,
 add column revision int default 1;
update lab_applications set stage=case status when 'approved' then 'Verified' when 'rejected' then 'Rejected' else 'Submitted' end;
create table lab_private.history(application bigint references lab_applications,revision int,actor uuid,decision text,
 reason text,stamp timestamptz default clock_timestamp(),snapshot jsonb);
create function lab_private.admin() returns boolean language sql stable as $$
 select exists(select from public.profiles where id=auth.uid() and role='super_admin' and status='active')
$$;

-- Keep the original provision_approved_lab trigger for first approvals. Only the review RPC may write status.
drop trigger provision_approved_lab on lab_applications;
create trigger provision_approved_lab before update of status on lab_applications
 for each row when (old.status='pending' and new.status='approved' and old.lab_id is null)
 execute function provision_approved_lab();

create function public.lab_application(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); a lab_applications; f jsonb:=payload->'form'; c lab_private.config;
 email_key text; missing text[]; next_stage text:=payload->>'stage'; note text:=nullif(trim(payload->>'reason'),'');
 b jsonb; branch_key bigint; idx int:=0; org bigint; doc text;
begin
 select * into strict c from lab_private.config where id=1;
 if action in ('review','queue','invite','configure') then
  if not lab_private.admin() then raise exception 'Super admin required'; end if;
  if action='review' and next_stage is null then raise exception 'Select a decision';end if;
  if action='configure' then
   if jsonb_array_length(payload->'checklist')<1 or jsonb_typeof(payload->'agreements')<>'object'
    or not (payload->'agreements' ?& array['Terms of service','Fees','Data processing agreement']) then raise exception 'Incomplete checklist'; end if;
   update lab_private.config set checklist=array(select jsonb_array_elements_text(payload->'checklist')),agreements=payload->'agreements' where id=1;
   return '{}';
  elsif action='queue' then
   return jsonb_build_object('config',c,'items',(select jsonb_agg(to_jsonb(x)||jsonb_build_object('history',
    (select jsonb_agg(to_jsonb(h)-'snapshot' order by stamp) from lab_private.history h where h.application=x.id))
    order by x.created_at desc) from lab_applications x));
  elsif action='invite' then
   email_key:=lower(trim(f->>'email'));
   if email_key !~ '^.+@.+[.].+$' then raise exception 'Provide an email'; end if;
   insert into lab_private.invites values(email_key,jsonb_build_object('lab_name',f->>'lab_name','email',email_key),u);
   perform lab_private.notify('claim/'||gen_random_uuid(),email_key,'Application started','/lab/register');
   return '{}';
  end if;
  select * into strict a from lab_applications where id=(payload->>'id')::bigint for update;
  if a.applicant_id=u or a.stage is distinct from payload->>'expected' or a.revision is distinct from (payload->>'revision')::int then raise exception 'Refresh this application'; end if;
  if next_stage in ('Suspended','Delisted') and a.lab_id is not null then
   update lab_organizations set lifecycle=next_stage,is_active=false where id=a.lab_id;
  elsif a.stage not in ('Submitted','Site visit scheduled','Awaiting approval') then raise exception 'Already decided';
  elsif next_stage='Verified' then
   if a.stage<>'Awaiting approval' or not exists(select from lab_private.history where application=a.id
    and revision=a.revision and decision='Awaiting approval' and actor<>u) then raise exception 'A different second reviewer is required'; end if;
   if a.lab_id is null then
    update lab_applications set status='approved' where id=a.id returning lab_id into strict org;
    if org is null then raise exception 'Provisioning failed'; end if;
   else
    org:=a.lab_id;
    update lab_applications set status='approved',reviewed_at=now(),reviewed_by=u where id=a.id;
    update lab_organizations set name=a.lab_name,email=a.email,phone=a.phone,registration_number=a.registration_number,
     is_active=true,is_verified=true,lifecycle='Verified',expires_at=now()+interval '12 months' where id=org;
   end if;
   for b in select value from jsonb_array_elements(a.branches) loop
    select id into branch_key from lab_branches where lab_id=org order by id offset idx limit 1;
    if branch_key is null then
     insert into lab_branches(lab_id,name,address) values(org,b->>'name',b->>'address') returning id into branch_key;
    end if;
    update lab_branches set name=b->>'name',address=concat_ws(', ',b->>'address',b->>'city',b->>'state'),
     phone=coalesce(nullif(b->>'phone',''),a.phone),hours=(select jsonb_object_agg(
       array_position(array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],h->>'day')::text,
       jsonb_build_object('open',h->>'openTime','close',h->>'closeTime')) from jsonb_array_elements(b->'operating_hours') h
       where (h->>'isOpen')::boolean) where id=branch_key;
    idx:=idx+1;
   end loop;
   update lab_organizations set settings=settings||jsonb_build_object('photo',a.evidence->'Laboratory photo',
    'test_catalog',a.test_catalog,'website',a.website,'contact_person_name',a.contact_person_name) where id=org;
   insert into lab_test_catalog(lab_id,name,category,lab_price,hp_price,home_collection,is_active)
   select org,t->>'name',t->>'category',(t->>'price')::numeric,(t->>'price')::numeric,a.home_collection,false
   from jsonb_array_elements(a.test_catalog->'custom_tests') t on conflict do nothing;
   insert into lab_test_catalog(lab_id,name,category,lab_price,hp_price,home_collection,is_active)
   select org,t,'Unmapped',0,0,a.home_collection,false from jsonb_array_elements_text(a.test_catalog->'selected_tests') t on conflict do nothing;
  elsif next_stage='Rejected' then
   update lab_applications set status='rejected',reviewed_by=u,reviewed_at=now() where id=a.id and lab_id is null;
  elsif next_stage is null or next_stage not in ('More information needed','Site visit scheduled','Awaiting approval')
    or a.stage='Awaiting approval' and next_stage='Awaiting approval' then raise exception 'Invalid review step';
  end if;
  if next_stage in ('Rejected','Suspended','Delisted','More information needed','Site visit scheduled') and note is null then raise exception 'Include a reason or visit details'; end if;
  insert into lab_private.history values(a.id,a.revision,u,next_stage,note,clock_timestamp(),to_jsonb(a));
  update lab_applications set stage=next_stage,reason=note where id=a.id;
  perform lab_private.notify('review/'||gen_random_uuid(),a.email,'Application '||lower(next_stage),'/lab/register',null,now(),note);
  return '{}';
 end if;
 if not lab_private.active() then raise exception 'Verify your email'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into a from lab_applications where applicant_id=u order by created_at desc limit 1 for update;
 if action='load' then
  select lower(email) into email_key from auth.users where id=u and email_confirmed_at is not null;
  with claim as (delete from lab_private.invites where email=email_key returning form)
   insert into lab_private.drafts(actor,form) select u,form from claim on conflict do nothing;
  return jsonb_build_object('application',case when a.id is not null then to_jsonb(a) end,'config',c,'draft',(select to_jsonb(d) from lab_private.drafts d where actor=u));
 end if;
 if a.stage in ('Submitted','Awaiting approval','Site visit scheduled','Delisted') then
  if action='submit' and a.stage='Submitted' then return jsonb_build_object('email',a.email,'existing',true); end if;
  raise exception 'This application is under review or closed';
 end if;
 if action='save' then
  if coalesce((payload->>'step')::int,-1) not between 0 and 3 or jsonb_typeof(f)<>'object' then raise exception 'Invalid draft';end if;
  insert into lab_private.drafts values(u,f,(payload->>'step')::int,now()) on conflict(actor) do update set form=f,step=excluded.step,saved=now();
  return '{}';
 end if;
 if action<>'submit' or f is null then raise exception 'Invalid application'; end if;
 select array_agg(label) into missing from unnest(c.checklist) label where not exists(
  select from lab_private.documents d where d.actor=u and d.id::text=f->'evidence'->>label and d.label=label);
 if a.lab_id is not null and jsonb_array_length(f->'branches')<(select count(*) from lab_branches where lab_id=a.lab_id)
 then raise exception 'Keep the accepted branches when renewing'; end if;
 if coalesce(f->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Enter your application email';end if;
 if missing is not null or f->'agreements' is distinct from c.agreements
  or exists(select from unnest(array['lab_name','email','contact_person_name','registration_number','phone']) k where coalesce(trim(f->>k),'')='')
  or coalesce(jsonb_array_length(f->'branches'),0)=0 or exists(select from jsonb_array_elements(f->'branches') x
    where coalesce(trim(x->>'address'),'')='' or coalesce(trim(x->>'name'),'')='' or not exists(select from jsonb_array_elements(x->'operating_hours') h
    where (h->>'isOpen')::boolean and (h->>'openTime')::time<(h->>'closeTime')::time))
  or exists(select from jsonb_array_elements(f->'branches') x,jsonb_array_elements(x->'operating_hours') h
    where (h->>'isOpen')::boolean and (h->>'openTime')::time>=(h->>'closeTime')::time)
  or coalesce(jsonb_array_length(f#>'{test_catalog,selected_categories}')+jsonb_array_length(f#>'{test_catalog,selected_tests}')+
    jsonb_array_length(f#>'{test_catalog,custom_tests}'),0)=0 then raise exception 'Complete the checklist, branches and agreements'; end if;
 if a.id is null then
  insert into lab_applications(applicant_id,lab_name,registration_number,contact_person_name,email,phone,branches,test_catalog)
   values(u,f->>'lab_name',trim(f->>'registration_number'),f->>'contact_person_name',f->>'email',f->>'phone',f->'branches',f->'test_catalog') returning * into a;
 else
  update lab_applications set revision=revision+1,status=case when lab_id is null then 'pending' else status end where id=a.id returning * into a;
 end if;
 update lab_applications set lab_name=f->>'lab_name',registration_number=trim(f->>'registration_number'),contact_person_name=f->>'contact_person_name',
 email=f->>'email',phone=f->>'phone',branches=f->'branches',test_catalog=f->'test_catalog',lab_type=f->>'lab_type',website=f->>'website',
 home_collection=(f->>'home_collection')::boolean,turnaround_time_hours=(f->>'turnaround_time_hours')::int,evidence=f->'evidence',
 agreements=c.agreements,signed_at=now(),stage='Submitted',reason=null where id=a.id;
 insert into lab_private.history values(a.id,a.revision,u,'Submitted',null,clock_timestamp(),f);
 delete from lab_private.drafts where actor=u;
 perform lab_private.notify('submission/'||a.id||'/'||a.revision,f->>'email','Application submitted','/lab/register');
 return jsonb_build_object('email',f->>'email','existing',false);
end $$;
revoke all on function lab_badge,lab_application,lab_identity from public,anon;
grant execute on function lab_badge,lab_application,lab_identity to authenticated;
commit;
