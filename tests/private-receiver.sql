do $$
declare t uuid; a uuid; b uuid; r uuid; d text:=repeat('b',64); j jsonb; before_balance bigint;
begin
 select id,owner_user_id into t,a from tenants where slug='teststore';
 select branch_id into b from branch_channels where tenant_id=t limit 1;
 assert b is not null;
 assert not has_function_privilege('authenticated','receiver_device(text,text,jsonb)','execute');
 assert not has_table_privilege('anon','private_receiver','select');
 assert not has_table_privilege('authenticated','receiver_release','select');
 perform publish_receiver(a,encode(sha256(convert_to(repeat('a',900),'UTF8')),'hex'),encode(convert_to(repeat('a',900),'UTF8'),'base64'));
 assert (select count(*) from receiver_release)=1;
 begin
 perform receiver_admin(gen_random_uuid(),t,'allow',null,'{}');
 raise exception 'cross-tenant';
 exception when insufficient_privilege then null;end;
 perform receiver_admin(a,t,'allow',null,'{}');
 begin
 perform receiver_admin((select owner_user_id from tenants where slug='otherstore'),t,'pair',(select revision from private_receiver where tenant_id=t),jsonb_build_object('digest',repeat('c',64)));
 raise exception 'different tenant paired';
 exception when insufficient_privilege then null;end;
 perform receiver_admin(a,t,'qr',(select revision from private_receiver where tenant_id=t),jsonb_build_object('payload',repeat('x',60),'merchant','Demo'));
 perform receiver_admin(a,t,'approve',(select revision from private_receiver where tenant_id=t),jsonb_build_object('partner','partner-special','key',repeat('x',130)));
 perform receiver_admin(a,t,'pair',(select revision from private_receiver where tenant_id=t),jsonb_build_object('digest',repeat('a',64)));
 j:=receiver_device('pair',repeat('a',64),jsonb_build_object('token',d));
 begin
 perform receiver_device('pair',repeat('a',64),jsonb_build_object('token',d));
 raise exception 'code reused';
 exception when insufficient_privilege then null;end;
 perform receiver_admin(a,t,'pair',(select revision from private_receiver where tenant_id=t),jsonb_build_object('digest',repeat('c',64)));
 perform receiver_device('pair',repeat('c',64),jsonb_build_object('token',repeat('d',64)));
 begin
 perform receiver_device('status',d,'{}');
 raise exception 'first device still active';
 exception when insufficient_privilege then null;end;
 d:=repeat('d',64);
 perform receiver_admin(a,t,'personal',(select revision from private_receiver where tenant_id=t),'{}');
 assert payment_channels(t,b,true)->>'personal_partner'='partner-special';
 assert payment_channels(t,b)->>'personal_secret' is null;
 assert payment_channels(t,null,true)->>'personal_partner' is null;
 before_balance:=tenant_ledger_balance(t);
 for i in 1..2 loop
 perform receiver_device('signal',d,'{"event":"duplicate","source":"bank","amount":31000}');
 end loop;
 assert (select count(*) from receiver_signals where tenant_id=t)=1;
 assert before_balance=tenant_ledger_balance(t);
 update platform_settings set maintenance_app=true;
 assert (receiver_device('status',d,'{}')->>'seconds')::int=30;
 update platform_settings set receiver_since=now()-interval '31 seconds';
 assert payment_channels(t,b,true)->>'personal_partner' is null;
 update platform_settings set maintenance_app=false;
 assert payment_channels(t,b,true)->>'personal_partner'='partner-special';
 update platform_settings set maintenance_app=true;
 perform receiver_device('rotate',d,'{}');
 update platform_settings set maintenance_app=false;
 assert payment_channels(t,b,true)->>'personal_partner' is null;
 perform receiver_admin(a,t,'deny',(select revision from private_receiver where tenant_id=t),'{}');
 begin
 perform receiver_device('status',d,'{}');
 raise exception 'revoked phone';
 exception when insufficient_privilege then null;end;
end $$;
