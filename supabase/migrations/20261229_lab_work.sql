begin;
-- Replace the old per-test email with the single order-level notice below.
drop trigger if exists notification_lab on lab_results;
create table lab_private.reports(result bigint primary key references lab_results,path text unique,iv text,digest text,uploader uuid,created timestamptz default now());
create table lab_private.shares(id uuid primary key default gen_random_uuid(),result bigint references lab_results,provider uuid,
 patient uuid,expires timestamptz default now()+interval '7 days',revoked timestamptz);
create table lab_private.referrals(visit uuid primary key references lab_private.visits,path text unique,iv text,mime text,confirmed_by uuid);
create table lab_private.feedback(visit uuid primary key references lab_private.visits,ratings jsonb not null,comment text,
 reply text,reported boolean default false,created timestamptz default now());
create table lab_private.bank(id uuid primary key default gen_random_uuid(),org bigint,actor uuid,bank text,account text,
 available timestamptz default now()+interval '24 hours',created timestamptz default now());
create table lab_private.letters(org bigint,plan text check(plan in ('Pro','Facility')),price numeric check(price>0),
 signer uuid,signed_at timestamptz default now(),primary key(org,plan));

create or replace function provision_lab_work() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='awaiting_sample' and old.status='new' then
  insert into lab_samples(lab_id,order_id,sample_number,patient_id,test_name,collection_type)
  select new.lab_id,new.id,generate_lab_sample_number(),new.patient_id,t.test_name,new.collection_type
  from lab_order_tests t where t.order_id=new.id and not exists(select from lab_samples where order_id=new.id and test_name=t.test_name);
 elsif new.status='processing' then
  insert into lab_results(lab_id,order_id,sample_id,patient_id,test_name,status)
  select new.lab_id,new.id,s.id,new.patient_id,s.test_name,'processing' from lab_samples s
   where s.order_id=new.id and s.status='processing' and not exists(select from lab_results where sample_id=s.id);
 elsif new.status in ('results_ready','completed') and (not exists(select from lab_order_tests where order_id=new.id)
  or exists(select from lab_order_tests t where t.order_id=new.id and not exists(select from lab_results r where r.order_id=new.id
   and r.test_name=t.test_name and r.status='published' and r.report_url is not null))) then raise exception 'Publish every result first';
 end if;
 return new;
end $$;

create function public.lab_transition(oid bigint,expected text,action text,details jsonb default '{}')
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o lab_orders; v lab_private.visits; s lab_samples; staff uuid:=auth.uid(); who uuid; ref text:=nullif(trim(details->>'reference'),'');
 event_name text:=action; subject_id uuid; receipt text; now_wat date:=(now() at time zone 'Africa/Lagos')::date;
begin
 select * into strict o from lab_orders where id=oid for update;
 if not lab_private.member(o.lab_id,o.branch_id) or (o.branch_id is null and not lab_private.member(o.lab_id,null,true)) or o.status is distinct from expected or o.status in ('cancelled','completed') then raise exception 'Access denied or order changed'; end if;
 select * into v from lab_private.visits where order_id=oid for update;
 subject_id:=v.id;
 if action='accept' and o.status='new' then
  if exists(select from lab_private.referrals where visit=v.id and confirmed_by is null) then raise exception 'Review the request and confirm the tests'; end if;
  update lab_orders set status='awaiting_sample',accepted_at=now(),accepted_by=staff where id=oid;
 elsif action='assign' and v.method='home' and v.checked_in is null then
  who:=(details->>'collector')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(who::text,17));
  if not exists(select from lab_staff t join lab_organizations l on l.id=t.lab_id join profiles p on p.id=t.user_id
   where t.lab_id=o.lab_id and t.user_id=who and t.is_active and p.status='active' and (t.branch_id=v.branch or l.owner_id=who))
   or exists(select from lab_private.visits where collector=who and state='Confirmed' and id<>v.id and starts<v.reserved_until and reserved_until>v.starts)
   then raise exception 'Collector unavailable'; end if;
  update lab_private.visits set collector=who where id=v.id;
 elsif action='checkin' and v.state='Confirmed' and v.checked_in is null then
  if v.branch is distinct from (details->>'branch')::bigint or v.code is distinct from upper(trim(details->>'code'))
   or o.collection_date is distinct from now_wat or v.method='home' and v.collector is distinct from staff then raise exception 'Check the branch, visit date, collector and pass'; end if;
  update lab_private.visits set checked_in=now(),checked_by=staff where id=v.id;
 elsif action='attended' and v.checked_in is null and v.state='Confirmed' and ref is not null
   and now() between v.starts+interval '15 minutes' and v.starts+interval '48 hours' then
  update lab_private.visits set checked_in=now(),checked_by=staff,reason=ref where id=v.id;
 elsif action in ('collect','process') and o.status in ('awaiting_sample','processing') then
  select * into strict s from lab_samples where id=(details->>'sample')::bigint and order_id=oid and lab_id=o.lab_id for update;
  if action='collect' and s.status='awaiting' and ref is not null then
   if v.id is not null and (v.checked_in is null or v.method='home' and v.collector is distinct from staff) then raise exception 'Verify the visit before collection'; end if;
   update lab_samples set status='collected',collected_at=clock_timestamp(),collected_by=staff,specimen=ref where id=s.id;
   update lab_order_tests set stage='collected' where order_id=oid and test_name=s.test_name;
   event_name:='sample_collected';
  elsif action='process' and s.status='collected' then
   update lab_samples set status='processing' where id=s.id;
   update lab_order_tests set stage='processing' where order_id=oid and test_name=s.test_name;
   update lab_orders set status='processing' where id=oid;
  else raise exception 'Check the specimen status and reference'; end if;
  subject_id:=gen_random_uuid();
 elsif action='cancel' and ref is not null and o.status in ('new','awaiting_sample','processing') then
  update lab_orders set status='cancelled',cancelled_by=staff,cancel_reason=ref where id=oid;
  if v.id is not null then perform lab_private.close_visit(v,'Cancelled',ref);end if;
 else raise exception 'Invalid order change'; end if;
 if v.id is not null and action in ('checkin','attended') then
  update lab_private.tasks set closed=now() where visit=v.id and kind='Attendance overdue' and closed is null;
 end if;
 perform log_lab_activity(o.lab_id,event_name,'order',oid,jsonb_build_object('sample',s.id,'collector',who));
 if subject_id is not null then insert into lab_private.events values(event_name,subject_id,o.lab_id,now()) on conflict do nothing; end if;
 if v.id is not null and action in ('accept','collect','process','assign') then
  perform lab_private.notify(action||'/'||v.id,(select email from profiles where id=v.patient),'Order updated','/appointments',oid);
 end if;
end $$;

-- A validated, encrypted file is staged in the same transaction as its draft.
-- No test line is released until every required specimen has a complete PDF.
create or replace function save_lab_report(result_key bigint,report_summary text,interpretation text,analytes jsonb,
 report_path text,expected_version timestamptz default null) returns void
 language plpgsql security definer set search_path=public,pg_temp as $$
declare r lab_results; o lab_orders; v lab_private.visits; mail text;
begin
 select * into strict o from lab_orders where id=(select order_id from lab_results where id=result_key) for update;
 select * into strict r from lab_results where id=result_key for update;
 if not lab_private.member(o.lab_id,o.branch_id) or (o.branch_id is null and not lab_private.member(o.lab_id,null,true)) or r.lab_id<>o.lab_id or r.patient_id<>o.patient_id or o.status not in ('processing','results_ready')
 or r.updated_at is distinct from expected_version or r.status='published' or exists(select from lab_private.reports where result=r.id)
 then raise exception 'Report changed or access denied. Reload before saving'; end if;
 if report_path is not null and (not can_publish_results(r.lab_id) or not exists(select from storage.objects where bucket_id='lab-private' and name=report_path)
  or split_part(report_path,'/',1)<>r.lab_id::text or split_part(report_path,'/',2)<>r.id::text
  or not exists(select from lab_samples where order_id=o.id and id=r.sample_id and status in ('processing','completed'))
  or exists(select from jsonb_array_elements(analytes) x where coalesce(trim(x->>'analyte'),'')='' or coalesce(trim(x->>'value'),'')=''))
 then raise exception 'Invalid or incomplete report'; end if;
 delete from lab_result_rows where result_id=r.id;
 insert into lab_result_rows(result_id,analyte,value,ref_range,flag,sort_order)
 select r.id,x->>'analyte',x->>'value',coalesce(x->>'range',''),x->>'flag',n
 from jsonb_array_elements(analytes) with ordinality as item(x,n);
 update lab_results set summary=report_summary,comment=interpretation,entered_by=auth.uid(),status='review',
 reporting_lab=(select name from lab_organizations where id=r.lab_id),
 sample_reference=(select coalesce(specimen,sample_number) from lab_samples where id=r.sample_id),
 report_url=report_path,published_by=case when report_path is not null then auth.uid() end where id=r.id;
 if report_path is null then return; end if;
 if exists(select from lab_order_tests t where t.order_id=o.id and not exists(select from lab_results x
   where x.order_id=o.id and x.test_name=t.test_name and x.report_url is not null))
   or exists(select from lab_results where order_id=o.id and report_url is null) then return; end if;
 update lab_results set status='published',published_at=now() where order_id=o.id and status<>'published';
 update lab_samples set status='completed' where order_id=o.id;
 update lab_order_tests set stage='completed' where order_id=o.id;
 update lab_orders set status='results_ready' where id=o.id;
 perform log_lab_activity(o.lab_id,'results_ready','order',o.id);
 update lab_orders set status='completed',completed_at=now() where id=o.id;
 perform log_lab_activity(o.lab_id,'completed','order',o.id);
 select * into v from lab_private.visits where order_id=o.id;
 if found then
  update lab_private.visits set state='Completed' where id=v.id;
  insert into lab_private.events values('lab_order_completed',v.id,o.lab_id,now()) on conflict do nothing;
 end if;
 select email into mail from profiles where id=o.patient_id;
 perform lab_private.notify('result/'||o.id,mail,'Result ready','/results?release='||o.id,o.id);
 perform lab_private.notify('review/'||o.id,mail,'Review your visit','/appointments',o.id,now()+interval '30 minutes');
end $$;
-- Only the edge function can link a file after validation.
create function public.lab_draft(result_key bigint,report_summary text,interpretation text,analytes jsonb,expected_version timestamptz)
 returns void language sql security definer set search_path=public,pg_temp as $$
 select save_lab_report(result_key,report_summary,interpretation,analytes,null,expected_version)
$$;

create function public.lab_workspace(org_id bigint,mark text default null) returns jsonb
 language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_access boolean:=lab_private.member(org_id,null,true);
begin
 if not lab_private.member(org_id) then raise exception 'Sign in again'; end if;
 if mark is not null then update lab_notifications set is_read=true where user_id=auth.uid() and lab_id=org_id and (mark='all' or id::text=mark); end if;
 return jsonb_build_object(
 'orders',(select jsonb_agg(to_jsonb(o)||jsonb_build_object('patient',jsonb_build_object('full_name',p.full_name,'phone',p.phone,
 'date_of_birth',to_jsonb(p)->'date_of_birth','gender',to_jsonb(p)->'gender'),'lab_branches',jsonb_build_object('name',b.name),
 'lab_order_tests',(select jsonb_agg(t) from lab_order_tests t where order_id=o.id),
 'visit',to_jsonb(v)-'code','referral',case when f.visit is not null then f.confirmed_by is not null end) order by o.created_at desc)
 from lab_orders o join profiles p on p.id=o.patient_id left join lab_branches b on b.id=o.branch_id
 left join lab_private.visits v on v.order_id=o.id left join lab_private.referrals f on f.visit=v.id
 where o.lab_id=org_id and lab_private.member(org_id,o.branch_id) and (o.branch_id is not null or owner_access)),
 'samples',(select jsonb_agg(to_jsonb(s)||jsonb_build_object('patient',jsonb_build_object('full_name',p.full_name),'lab_orders',jsonb_build_object('collection_time',o.collection_time)) order by s.id desc)
 from lab_samples s join lab_orders o on o.id=s.order_id join profiles p on p.id=o.patient_id where o.lab_id=org_id and o.status<>'cancelled' and lab_private.member(org_id,o.branch_id) and (o.branch_id is not null or owner_access)),
 'results',(select jsonb_agg(to_jsonb(r)||jsonb_build_object('patient',jsonb_build_object('full_name',p.full_name),'lab_samples',jsonb_build_object('sample_number',coalesce(s.specimen,s.sample_number)),
 'lab_result_rows',(select jsonb_agg(x) from lab_result_rows x where result_id=r.id)) order by r.id desc)
 from lab_results r join lab_orders o on o.id=r.order_id join profiles p on p.id=o.patient_id join lab_samples s on s.id=r.sample_id
 where o.lab_id=org_id and o.status<>'cancelled' and lab_private.member(org_id,o.branch_id) and (o.branch_id is not null or owner_access)),
 'notices',(select jsonb_agg(n order by n.created_at desc) from lab_notifications n where user_id=auth.uid() and lab_id=org_id),
 'requests',(select jsonb_agg((to_jsonb(v)-'code')||jsonb_build_object('site',b.name,'escalated',exists(select from lab_private.tasks where visit=v.id and closed is null)) order by deadline)
 from lab_private.visits v join lab_branches b on b.id=v.branch where org=org_id and lab_private.member(org_id,v.branch)
 and state in ('Requested','Awaiting patient decision','Ready for checkout','Checkout') and path='Request'),
 'team',(select jsonb_agg(jsonb_build_object('role',s.role,'id',s.user_id,'name',p.full_name,'branch',s.branch_id,'email',case when owner_access then p.email end))
 from lab_staff s join profiles p on p.id=s.user_id join lab_organizations l on l.id=s.lab_id where s.lab_id=org_id and s.is_active and (owner_access or s.user_id=l.owner_id or s.branch_id is not null and lab_private.member(org_id,s.branch_id))),
 'tests',case when owner_access then (select jsonb_agg(t order by t.name) from lab_test_catalog t where lab_id=org_id) end);
end $$;

create function public.my_lab_visits() returns setof jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select to_jsonb(v)||jsonb_build_object('lab',l.name,'site',b.name,'location',b.address,'milestone',o.status,
 'collected',(select count(*) from lab_samples s where s.order_id=o.id and collected_at is not null),
 'reviewed',exists(select from lab_private.feedback where visit=v.id),'referral',exists(select from lab_private.referrals where visit=v.id),
 'alternatives',case when v.state in ('Declined','Expired') then (select jsonb_agg(alt) from (
 select d.lab,d.org,d.site,d.branch from lab_private.directory d where d.org<>v.org and d.method=v.method and not d.paused
 and (v.method='walkin' or v.area=any(d.areas)) and d.master in (select (x->>'master')::bigint from jsonb_array_elements(v.quote->'lines') x)
 group by d.org,d.lab,d.branch,d.site having count(distinct d.master)=cardinality(v.tests) order by d.org limit 3) alt) end)
 from lab_private.visits v join lab_organizations l on l.id=v.org join lab_branches b on b.id=v.branch left join lab_orders o on o.id=v.order_id
 where v.patient=auth.uid() and (v.path='Request' or v.state not in ('Ready for checkout')) order by v.created desc
$$;
create function public.my_lab_reports() returns setof jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',r.id,'order',r.order_id,'lab',r.reporting_lab,'published',r.published_at,'owner',r.patient_id=auth.uid(),
 'shares',(select jsonb_agg(jsonb_build_object('id',s.id,'expires',s.expires)) from lab_private.shares s where s.result=r.id
 and s.revoked is null and s.expires>now() and auth.uid() in (s.patient,s.provider)))
 from lab_results r where r.status='published' and (r.patient_id=auth.uid() or exists(select from lab_private.shares s where s.result=r.id
 and s.revoked is null and s.expires>now() and s.provider=auth.uid())) order by r.published_at desc
$$;
revoke all on function lab_workspace,lab_transition,lab_draft,my_lab_visits,my_lab_reports from public,anon;
grant execute on function lab_workspace,lab_transition,lab_draft,my_lab_visits,my_lab_reports to authenticated;
commit;
