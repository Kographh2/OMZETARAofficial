-- Isolated database only. Stub pg_net and Vault, never call a real SMTP worker.
do $$
declare a uuid; stranger uuid:=gen_random_uuid(); lead uuid; job_id uuid; key uuid; addresses jsonb;
 sample jsonb:='{"business":"Demo","city":"Bandung","email":"Demo@example.invalid","source":"Demo form"}';
begin
 select user_id into strict a from platform_admins limit 1;
 assert not has_function_privilege('authenticated','public.take_outreach(uuid)','execute');
 assert not has_table_privilege('anon','public.business_leads','select');
 begin
 perform manage_outreach(stranger,'add',sample);
 raise exception 'non-admin accepted';
 exception when insufficient_privilege then null;end;
 assert manage_outreach(a,'add',sample)=1;
 assert manage_outreach(a,'add',sample)=0;
 select id,optout into strict lead,key from business_leads where email='demo@example.invalid';
 addresses:=jsonb_build_object('base','https://example.invalid','ids',jsonb_build_array(lead));
 assert manage_outreach(a,'sender','{"host":"smtp.example.invalid","sender":"info@example.invalid","credentials":{"user":"test"}}')=1;
 assert manage_outreach(a,'send',addresses)=0;
 assert manage_outreach(a,'consent',jsonb_build_object('id',lead,'evidence','demo form 2026-12-30'))=1;
 assert manage_outreach(a,'send',addresses)=1;
 assert manage_outreach(a,'send',addresses)=0;
 select job into strict job_id from business_leads where id=lead;
 assert take_outreach(job_id)->>'email'='demo@example.invalid';
 assert take_outreach(job_id) is null;
 perform finish_outreach(job_id,true);
 assert manage_outreach(a,'send',addresses)=0;
 perform stop_outreach(key);
 assert manage_outreach(a,'consent',jsonb_build_object('id',lead,'evidence','demo form 2026-12-30'))=0;
 assert manage_outreach(a,'add',sample)=0;
 assert (select state from business_leads where id=lead)='stopped';
end $$;
