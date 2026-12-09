create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('healthprovida-reminders','0 * * * *',$$select public.enqueue_booking_reminders()$$);
select cron.schedule('healthprovida-slot-holds','* * * * *',$$select public.expire_booking_holds()$$);
select cron.schedule('healthprovida-notices','* * * * *',$job$
 select net.http_post(url:=rtrim(base.decrypted_secret,'/')||'/functions/v1/deliver-notices',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token.decrypted_secret),body:='{}'::jsonb)
 from vault.decrypted_secrets base,vault.decrypted_secrets token
 where base.name='healthprovida_supabase_url' and token.name='healthprovida_delivery_token'
$job$);
