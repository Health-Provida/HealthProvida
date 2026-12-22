-- Run after the lab migrations on a disposable database. No emails leave this transaction.
begin;
do $test$
declare
 applicant uuid:=gen_random_uuid(); reviewer uuid; other uuid; org bigint; aid bigint;
 docs jsonb; f jsonb; choice jsonb; n text:='QA-'||applicant;
begin
 select id into strict reviewer from profiles where role='super_admin' and status='active' limit 1;
 select id into strict other from profiles where role='super_admin' and status='active' and id<>reviewer limit 1;
 insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values(applicant,applicant||'@example.invalid','{}',now());
 insert into lab_private.sessions values(applicant,applicant,now());
 perform set_config('request.jwt.claim.sub',applicant::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',applicant,'session_id',applicant)::text,true);
 insert into lab_private.documents(actor,label,path,mime,iv) select applicant,x,gen_random_uuid(),'image/png','test'
 from lab_private.config c,unnest(c.checklist) x;
 select jsonb_object_agg(label,id) into docs from lab_private.documents where actor=applicant;
 f:=jsonb_build_object('lab_name','QA laboratory','registration_number',n,'email','test@example.invalid','phone','123456789',
 'contact_person_name','Owner','home_collection',true,'evidence',docs,'agreements',(select agreements from lab_private.config),
 'branches','[{"name":"Main","address":"1 Road","operating_hours":[{"day":"Monday","isOpen":true,"openTime":"09:00","closeTime":"17:00"}]},{"name":"East","address":"2 Road","operating_hours":[{"day":"Friday","isOpen":true,"openTime":"09:00","closeTime":"17:00"}]}]'::jsonb,
 'test_catalog','{"selected_categories":["Haematology"],"selected_tests":[],"custom_tests":[]}'::jsonb);
 set local role authenticated;
 perform lab_application('save',jsonb_build_object('form',f,'step',2));
 if lab_application('load')#>>'{draft,form,registration_number}' is distinct from n then raise exception 'Draft missing';end if;
 perform lab_application('submit',jsonb_build_object('form',f));
 aid:=(lab_application('load')#>>'{application,id}')::bigint;
 if lab_badge() then raise exception 'Premature access';end if;
 choice:=jsonb_build_object('id',aid,'revision',1,'expected','Submitted','stage','Awaiting approval');
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 perform lab_application('review',choice);
 choice:=choice||'{"stage":"Verified","expected":"Awaiting approval"}';
 begin perform lab_application('review',choice);raise exception 'Same reviewer approved';
 exception when others then if sqlerrm not like 'A different second%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform lab_application('review',choice);
 begin perform lab_application('review',choice);raise exception 'Duplicate approval';
 exception when others then if sqlerrm not like 'Refresh%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',applicant::text,true);
 if not lab_badge() then raise exception 'Missing badge';end if;
 reset role;
 select id into strict org from lab_organizations where owner_id=applicant;
 if (select count(*) from lab_branches where lab_id=org)<>2 then raise exception 'Branch loss';end if;
 update lab_organizations set expires_at=now()+interval '60 days' where id=org;
 perform lab_private.tick();perform lab_private.tick();
 if (select count(*) from lab_private.jobs where key like 'Annual renewal/'||org||'/%')<>1 then raise exception 'Renewal reminder';end if;
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 perform lab_application('review',choice||'{"expected":"Verified","stage":"Suspended","reason":"QA"}');
 perform set_config('request.jwt.claim.sub',applicant::text,true);
 if lab_badge() then raise exception 'Suspended badge';end if;
 perform lab_application('submit',jsonb_build_object('form',f));
 choice:=choice||'{"revision":2,"expected":"Submitted","stage":"Awaiting approval"}';
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 perform lab_application('review',choice);
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform lab_application('review',choice||'{"expected":"Awaiting approval","stage":"Verified"}');
 if (select count(*) from lab_organizations where owner_id=applicant)<>1 or
 (select count(*) from lab_staff where lab_id=org and is_active)<>1 or (select count(*) from lab_branches where lab_id=org)<>2
 then raise exception 'Renewal changed membership';end if;
end $test$;
rollback;
