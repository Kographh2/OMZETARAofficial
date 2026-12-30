do $$
declare actor uuid; c uuid; k uuid;
begin
 select user_id into strict actor from platform_admins limit 1;
 assert not has_function_privilege('authenticated','manual_outreach(uuid,uuid,boolean)','execute');
 assert manage_outreach(actor,'add','{"business":"Demo","city":"Bandung","email":"manual@example.invalid","source":"Demo form"}')=1;
 select id,optout into strict c,k from business_leads where email='manual@example.invalid';
 begin
  perform manual_outreach(gen_random_uuid(),c,false);
  raise exception 'non-admin accepted';
 exception when insufficient_privilege then null;end;
 assert manual_outreach(actor,c,false)->>'email'='manual@example.invalid';
 assert exists(select from business_leads where id=c and consent_at is null and state='new' and job is null);
 assert manual_outreach(actor,c,true)->>'recorded'='true';
 assert exists(select from business_leads where id=c and consent_at is null and state='manual' and job is null and sent_at is not null);
 assert manual_outreach(actor,c,true) is null;
 perform stop_outreach(k);
 assert manual_outreach(actor,c,false) is null;
 assert manual_outreach(actor,c,true) is null;
end $$;
