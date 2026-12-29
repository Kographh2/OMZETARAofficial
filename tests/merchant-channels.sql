-- Disposable database after tests/billing.sql and migration 0036
do $$
declare a uuid; t uuid; b uuid; r uuid; u uuid:=gen_random_uuid(); other uuid;
begin
 select owner_user_id,id into strict a,t from tenants where slug='teststore';
 select id into strict b from branches where tenant_id=t limit 1;
 assert not has_function_privilege('authenticated','payment_channels(uuid,uuid,boolean)','execute');
 insert into auth.users(id,email) values(u,'merchant@example.test');
 perform set_config('test.uid',u::text,true);
 other:=create_tenant_with_trial('Other','otherstore');
 begin
 perform save_channels(u,other,null,'main',true,true,null,null,null);
 raise exception 'admin cannot grant';
 exception when insufficient_privilege then null;end;
 perform save_channels(a,t,null,'main',true,true,null,null,null);
 assert not (payment_channels(t,b)->>'va')::boolean;
 select revision into r from merchant_channels where tenant_id=t;
 begin
 perform save_channels(u,t,b,'store',true,true,r,null,null);
 raise exception 'wrong tenant';
 exception when insufficient_privilege then null;end;
 perform save_channels(a,t,b,'store',true,true,r,null,null);
 assert (payment_channels(t,b)->>'va')::boolean;
 assert not (payment_channels(t,null)->>'va')::boolean;
 begin
 perform save_channels(a,t,null,'grant',true,false,r,null,null);
 raise exception 'stale accepted';
 exception when others then if sqlerrm<>'STALE_CONFIG' then raise;end if;end;
 perform save_channels(a,t,null,'grant',true,false,(select revision from merchant_channels where tenant_id=t),null,null);
 assert (payment_channels(t,b)->>'qris')::boolean and not (payment_channels(t,b)->>'va')::boolean;
 begin
 perform save_channels(a,t,b,'store',true,true,(select revision from merchant_channels where tenant_id=t),null,null);
 raise exception 'disabled accepted';
 exception when insufficient_privilege then null;end;
 perform save_channels(a,t,null,'grant',true,true,(select revision from merchant_channels where tenant_id=t),null,null);
 assert not (payment_channels(t,b)->>'va')::boolean;
 perform save_channels(a,other,null,'direct',false,true,null,'merchant-test','test-only');
 assert payment_channels(other,b) is null;
 assert payment_channels(other,null)->>'key' is null;
 assert payment_channels(other,null,true)->>'key'='test-only';
end $$;
