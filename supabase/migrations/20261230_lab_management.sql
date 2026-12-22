begin;
create function public.lab_manage(org_id bigint,action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare site bigint:=(payload->>'branch')::bigint; kind text:=payload->>'method'; item bigint:=(payload->>'test')::bigint;
 who uuid; h jsonb; ranges tstzrange[]; v lab_private.visits; code_list text; t lab_test_catalog;
begin
 if not lab_private.member(org_id,null,true) then raise exception 'Owner access required'; end if;
 if action='summary' then
  return jsonb_build_object('profile',(select to_jsonb(l) from lab_organizations l where id=org_id),
   'calendar',(select jsonb_agg(c) from lab_private.calendar c join lab_branches b on c.branch=b.id where b.lab_id=org_id),
   'offers',(select jsonb_agg(o) from lab_private.offers o join lab_branches b on o.branch=b.id where b.lab_id=org_id),
   'master',(select jsonb_agg(m order by m.name) from lab_private.master m),
   'promotions',(select jsonb_agg(p) from lab_private.promotions p where org=org_id),
   'letters',(select jsonb_agg(l) from lab_private.letters l where org=org_id),
   'reviews',(select jsonb_agg(f order by f.created desc) from lab_private.feedback f join lab_private.visits x on x.id=f.visit where x.org=org_id),
   'bank',(select jsonb_build_object('bank',bank,'last',right(account,4),'available',available) from lab_private.bank where org=org_id order by created desc limit 1),
   'finance',(select jsonb_agg(jsonb_build_object('reference',o.order_number,'total',x.quote->'total','fee',x.quote->'fee','margin',x.quote->'margin',
    'payment',x.payment,'expected',s.expected,'paid',s.paid,'gateway',s.reference,'attendance',x.checked_in,'date',o.created_at,'status',o.status) order by o.created_at desc)
    from lab_private.visits x join lab_orders o on o.id=x.order_id left join lab_private.settlements s on s.visit=x.id where x.org=org_id
    and (x.payment='Paid' or x.payment like 'Refund%' or x.state in ('Confirmed','Completed'))));
 end if;
 if action in ('schedule','price','staff','confirm') and not exists(select from lab_branches where lab_id=org_id and id=site and is_active) then raise exception 'Select your branch'; end if;
 case action
 when 'schedule' then
  h:=payload->'hours';
  if kind='home' and coalesce(jsonb_array_length(payload->'areas'),0)=0 then raise exception 'Provide a home service area'; end if;
  if h is null or h='{}' or exists(select from jsonb_each(h) where key !~ '^[1-7]$' or (value->>'open')::time>=(value->>'close')::time
    or value->>'open' is null or value->>'close' is null) then raise exception 'Check opening hours';end if;
  ranges:=array(select tstzrange((x->>'start')::timestamptz,(x->>'end')::timestamptz,'[)') from jsonb_array_elements(payload->'blackouts') x);
  perform 1 from lab_private.calendar where branch=site and method=kind for update;
  select string_agg(coalesce(o.order_number,'Checkout hold'),', ') into code_list from lab_private.visits x left join lab_orders o on o.id=x.order_id
  cross join lateral (select (x.starts at time zone 'Africa/Lagos') local_time) z
  cross join lateral (select h->(extract(isodow from z.local_time)::int::text) period) d
  where x.branch=site and x.method=kind and x.ends>now() and (x.state='Confirmed' or x.state='Checkout' and exists(select from lab_checkouts where appointment_id=x.id and state='pending' and expires_at>now()))
  and (period is null or local_time::time<(period->>'open')::time or (x.ends at time zone 'Africa/Lagos')>local_time::date+(period->>'close')::time
    or tstzrange(x.starts,x.reserved_until,'[)') && any(ranges));
  if code_list is not null then raise exception 'Resolve conflicting orders first: %',code_list;end if;
  insert into lab_private.calendar(branch,method,mode,paused,capacity,notice,buffer,areas,fee,blackouts,hours)
  values(site,kind,payload->>'mode',(payload->>'paused')::boolean,(payload->>'capacity')::int,(payload->>'notice')::int,(payload->>'buffer')::int,
   array(select jsonb_array_elements_text(payload->'areas')),case when kind='home' then (payload->>'fee')::numeric else 0 end,ranges,h)
  on conflict(branch,method) do update set mode=excluded.mode,paused=excluded.paused,capacity=excluded.capacity,notice=excluded.notice,
   buffer=excluded.buffer,areas=excluded.areas,fee=excluded.fee,blackouts=excluded.blackouts,hours=excluded.hours,confirmed_at=now();
 when 'confirm' then
  update lab_private.calendar set confirmed_at=now() where branch=site and method=kind;
  if not found then raise exception 'Save a schedule first'; end if;
 when 'price' then
  if coalesce(trim(payload->>'name'),'')='' then raise exception 'Local name required'; end if;
  if item is null then
   insert into lab_test_catalog(lab_id,name,category,lab_price,hp_price) values(org_id,trim(payload->>'name'),payload->>'category',0,0) returning id into item;
  end if;
  update lab_test_catalog set name=trim(payload->>'name'),category=payload->>'category',master_id=nullif(payload->>'master','')::bigint,
   lab_price=(payload->>'price')::numeric,hp_price=(payload->>'price')::numeric,is_active=true where id=item and lab_id=org_id returning * into strict t;
  if t.lab_price<=0 and payload->>'price_type'<>'on-request' then raise exception 'Provide a positive price or choose on-request';end if;
  if not exists(select from lab_private.calendar where branch=site and method=kind) then raise exception 'Save the branch schedule before setting prices';end if;
  insert into lab_private.offers(branch,method,test,price,price_type,duration,turnaround,active) values(site,kind,item,t.lab_price,
   payload->>'price_type',(payload->>'duration')::int,(payload->>'turnaround')::int,(payload->>'active')::boolean)
  on conflict(test,branch,method) do update set price=excluded.price,price_type=excluded.price_type,duration=excluded.duration,
    turnaround=excluded.turnaround,active=excluded.active,priced_at=now();
 when 'staff','remove' then
  select id into strict who from auth.users where lower(email)=lower(trim(payload->>'email')) and email_confirmed_at is not null;
  if who=auth.uid() then raise exception 'Owner access cannot be changed'; end if;
  if action='remove' then update lab_staff set is_active=false where lab_id=org_id and user_id=who;
  else
   if payload->>'role' not in ('lab_technician','lab_scientist','lab_phlebotomist') then raise exception 'Invalid assignment'; end if;
   insert into lab_staff(lab_id,user_id,role,branch_id) values(org_id,who,payload->>'role',site)
   on conflict(lab_id,user_id) do update set branch_id=site,role=excluded.role,is_active=true;
   perform lab_private.notify('assignment/'||gen_random_uuid(),payload->>'email','Staff invitation','/lab/dashboard');
  end if;
 when 'digest' then update lab_organizations set digest_time=(payload->>'time')::time where id=org_id;
 when 'letter' then
  insert into lab_private.letters(org,plan,price,signer) values(org_id,payload->>'plan',(payload->>'price')::numeric,auth.uid());
  insert into lab_private.events values('loi_signed',gen_random_uuid(),org_id,now());
 when 'reply','report' then
  select * into strict v from lab_private.visits where id=(payload->>'visit')::uuid and org=org_id;
  if coalesce(trim(payload->>'text'),'')='' then raise exception 'Enter a message'; end if;
  if action='reply' then
   update lab_private.feedback set reply=left(payload->>'text',2000) where visit=v.id and reply is null;
   if not found then raise exception 'Already replied';end if;
  else
   update lab_private.feedback set reported=true where visit=v.id and not reported;
   if found then insert into contact_messages(sender_name,sender_email,sender_type,subject,message)
    select name,email,'provider','Lab review moderation',v.id||' '||left(payload->>'text',2000) from lab_organizations where id=org_id;end if;
  end if;
 else raise exception 'Invalid action';end case;
 if action in ('schedule','confirm') then insert into lab_private.events values('availability_updated',gen_random_uuid(),org_id,now());end if;
 perform log_lab_activity(org_id,action,'management',coalesce(item,site),case when action in ('schedule','confirm','price') then payload else '{}' end);
 return '{}';
end $$;
create function public.lab_feedback(visit_id uuid,ratings jsonb,message text,concern boolean default false)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v lab_private.visits;
begin
 select * into strict v from lab_private.visits where id=visit_id and patient=auth.uid();
 if concern then
  insert into contact_messages(sender_name,sender_email,sender_type,subject,message) select full_name,email,'patient','Lab order or safety concern',visit_id||' '||message from profiles where id=auth.uid();
 else
  if v.state<>'Completed' or ratings->>'Overall' is null or exists(select from jsonb_each_text(ratings) where value !~ '^[1-5]$')
   then raise exception 'Rate a completed order'; end if;
  insert into lab_private.feedback(visit,ratings,comment) values(visit_id,ratings,left(message,2000));
 end if;
end $$;
create function public.lab_reviews(org_id bigint) returns setof jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('ratings',ratings,'comment',comment,'reply',reply) from lab_private.feedback f join lab_private.visits v on v.id=f.visit
 join lab_organizations l on l.id=v.org where v.org=org_id and not reported and lab_private.visible(l) order by f.created desc
$$;
create function public.lab_promotion(promo uuid,clicked boolean) returns void language sql security definer set search_path=public,pg_temp as $$
 update lab_private.promotions set clicks=clicks+clicked::int,impressions=impressions+(not clicked)::int
 where id=promo and current_date between starts and ends
$$;

create function public.lab_admin(action text,payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not lab_private.admin() then raise exception 'Super admin required'; end if;
 case action when 'summary' then return jsonb_build_object(
  'labs',(select jsonb_agg(jsonb_build_object('id',id,'name',name)) from lab_organizations),
  'master',(select jsonb_agg(m) from lab_private.master m),
  'offers',(select jsonb_agg(to_jsonb(o)||jsonb_build_object('name',t.name,'lab',t.lab_id,'master',t.master_id)) from lab_private.offers o join lab_test_catalog t on t.id=o.test),
  'tasks',(select jsonb_agg(t) from lab_private.tasks t where closed is null),
  'refunds',(select jsonb_agg(r) from lab_private.refunds r where state='Pending'),
  'settlements',(select jsonb_agg(to_jsonb(s)||jsonb_build_object('order',o.order_number,'amount',(v.quote->>'total')::numeric-(v.quote->>'margin')::numeric))
   from lab_private.settlements s join lab_private.visits v on v.id=s.visit join lab_orders o on o.id=v.order_id where s.paid is null),
  'failures',(select jsonb_agg(jsonb_build_object('key',key,'attempts',attempts,'kind',kind)) from lab_private.jobs where failed_at is not null and sent is null and not cancelled));
 when 'map' then
  update lab_test_catalog set master_id=(payload->>'master')::bigint where id=(payload->>'test')::bigint;
  update lab_private.offers set agreement=payload->>'agreement',margin=(payload->>'margin')::numeric where test=(payload->>'test')::bigint
   and branch=(payload->>'branch')::bigint and method=payload->>'method';
  perform log_lab_activity((select lab_id from lab_test_catalog where id=(payload->>'test')::bigint),'agreement','test',(payload->>'test')::bigint,payload);
 when 'master' then insert into lab_private.master(name,category,sample,preparation,synonyms) values(payload->>'name',payload->>'category',payload->>'sample',payload->>'preparation',string_to_array(payload->>'synonyms',','))
  on conflict(name) do update set preparation=excluded.preparation,synonyms=excluded.synonyms,sample=excluded.sample,category=excluded.category;
 when 'promote' then insert into lab_private.promotions(org,starts,ends,price) values((payload->>'org')::bigint,(payload->>'starts')::date,(payload->>'ends')::date,(payload->>'price')::numeric);
 when 'settle' then
  if not exists(select from lab_private.visits where id=(payload->>'visit')::uuid and payment='Paid' and checked_in is not null)
   and nullif(payload->>'paid','') is not null then raise exception 'Confirm payment and attendance before settlement';end if;
  if exists(select from lab_private.bank b join lab_private.visits v on v.org=b.org where v.id=(payload->>'visit')::uuid and b.available>now())
   then raise exception 'Bank details on hold'; end if;
  update lab_private.settlements set expected=(payload->>'expected')::date,paid=nullif(payload->>'paid','')::numeric,
   reference=payload->>'reference',updated=now() where visit=(payload->>'visit')::uuid;
 when 'refunded' then
  update lab_private.refunds set state='Refunded' where reference=payload->>'reference' and state='Pending';
  update lab_private.visits v set payment='Refunded' from lab_checkouts p where p.appointment_id=v.id and p.reference=payload->>'reference' and v.payment='Refund pending';
  perform lab_private.notify('refunded/'||(payload->>'reference'),(select email from profiles p join lab_checkouts c on p.id=c.patient_id where c.reference=payload->>'reference'),'Refund completed','/appointments');
 when 'follow-up' then
  perform lab_private.alert(v,'Support follow-up') from lab_private.visits v where v.id=(payload->>'visit')::uuid and exists(select from lab_private.tasks where visit=v.id and closed is null);
 when 'retry' then update lab_private.jobs set attempts=0,lease_until=null where key=payload->>'key' and sent is null;
 else raise exception 'Invalid action'; end case;
 return '{}';
end $$;
revoke all on function lab_manage,lab_admin,lab_feedback,lab_reviews,lab_promotion from public,anon;
grant execute on function lab_manage,lab_admin,lab_feedback to authenticated;
grant execute on function lab_reviews,lab_promotion to anon,authenticated;

create function lab_private.tick() returns void language plpgsql set search_path=public,pg_temp as $$
declare v lab_private.visits; wat timestamp:=now() at time zone 'Africa/Lagos'; d record;
begin
 update lab_checkouts set state='expired' where state='pending' and expires_at<=now();
 for v in select * from lab_private.visits where state='Requested' and escalate_at<=now() for update skip locked loop
  if v.deadline<=now() then perform lab_private.close_visit(v,'Expired','Response deadline passed');
  else
   insert into lab_private.tasks(visit,kind) values(v.id,'Reply overdue') on conflict do nothing;
   if found then perform lab_private.alert(v,'Request needs a reply'); end if;
  end if;
 end loop;
 insert into lab_private.tasks(visit,kind) select id,'Attendance overdue' from lab_private.visits where state='Confirmed' and checked_in is null
 and starts+interval '48 hours'<=now() on conflict do nothing;
 insert into lab_private.jobs(key,recipient,kind,route)
 select kind||'/'||l.id||'/'||wat::date,l.email,kind,route from lab_organizations l cross join lateral(values
 ('Confirm availability','/lab/settings',extract(isodow from wat)=1 and wat::time>='07:00'),
 ('Daily schedule','/lab/orders',wat::time>=l.digest_time),
 ('Annual renewal','/lab/register',(l.expires_at at time zone 'Africa/Lagos')::date-wat::date in (60,30)),
 ('Confirm prices','/lab/tests',extract(isodow from wat)=1 and exists(select from lab_private.offers o join lab_branches b on b.id=o.branch where b.lab_id=l.id and o.active and o.priced_at<now()-interval '90 days'))
 ) t(kind,route,due) where due and lab_private.visible(l) and l.email is not null on conflict do nothing;
 for d in select x.*,array_to_string(array(select label from unnest(c.checklist) label where not coalesce(x.form->'evidence','{}')?label),', ') missing
  from lab_private.drafts x cross join lab_private.config c where x.saved<now()-interval '24 hours' loop
  perform lab_private.notify('missing/'||d.actor||'/'||date_trunc('week',wat)::date,d.form->>'email','Missing items','/lab/register',null,now(),d.missing);
 end loop;
end $$;
select cron.schedule('healthprovida-lab-email','* * * * *',$job$
 select net.http_post(url:=rtrim(base.decrypted_secret,'/')||'/functions/v1/lab-delivery',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token.decrypted_secret),body:='{}'::jsonb)
 from vault.decrypted_secrets base,vault.decrypted_secrets token
 where base.name='healthprovida_supabase_url' and token.name='healthprovida_delivery_token'
$job$);
commit;
