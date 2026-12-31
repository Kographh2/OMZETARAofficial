-- Disposable database only, after tests/shop-live.sql and migration 0047.
begin;
do $$
declare o shop_orders; seller uuid; item uuid; result jsonb;
begin
 select * into strict o from shop_orders where method='omzepay' and state='packing' limit 1;
 select owner_id into seller from shop_stores where id=o.tenant_id;
 item:=(o.items->0->>'id')::uuid;
 assert not has_function_privilege('authenticated','shop_rate(uuid,uuid,uuid,int,text)','execute');
 assert not has_table_privilege('anon','shop_reviews','select');
 update shop_issuers set active=true where tenant_id=o.tenant_id;
 perform shop_run_v1(seller,'ship',jsonb_build_object('id',o.id));
 begin perform shop_rate(o.buyer,o.id,item,5,'early');raise exception 'before receipt';exception when insufficient_privilege then null;end;
 perform shop_run_v1(o.buyer,'finish',jsonb_build_object('id',o.id));
 begin perform shop_rate(seller,o.id,item,5,'seller');raise exception 'wrong buyer';exception when insufficient_privilege then null;end;
 begin perform shop_rate(o.buyer,o.id,gen_random_uuid(),5,'other');raise exception 'unrelated';exception when insufficient_privilege then null;end;
 begin perform shop_rate(o.buyer,o.id,item,6,'invalid');raise exception 'range';exception when check_violation then null;end;
 perform shop_rate(o.buyer,o.id,item,4,'Sesuai');
 begin perform shop_rate(o.buyer,o.id,item,1,'repeat');raise exception 'duplicate';exception when unique_violation then null;end;
 result:=shop_ratings(null);
 assert result->'counts'->item::text->>'4'='1';
 assert result->'recent'->0->>'body'='Sesuai';
 assert position(o.buyer::text in result::text)=0;
 assert shop_ratings(o.buyer)->'mine'->>(o.id::text||':'||item::text)='4';
 update shop_stores set approved=false where id=o.tenant_id;
 assert (shop_ratings(null)->'counts'->item::text) is null;
end $$;
rollback;
