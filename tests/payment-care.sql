-- Run in a disposable database after tests/billing.sql, tests/merchant-channels.sql and 0037.
do $$
declare a uuid;t uuid;u uuid; o uuid; k uuid; rev uuid; result jsonb;
begin
 select owner_user_id,id into strict a,t from tenants where slug='teststore';
 select owner_user_id into strict u from tenants where slug='otherstore';
 select id into strict o from orders where tenant_id=t and order_number='VA01';
 select revision into rev from channel_maintenance;
 begin
 perform set_channel_maintenance(u,rev,true,true,true);
 raise exception 'tenant set maintenance';
 exception when insufficient_privilege then null;end;
 perform set_channel_maintenance(a,rev,false,true,false);
 assert (select va and not qris and not retail from channel_maintenance);
 begin
 perform receipt_info(t,u,null,'receipt',o,null,'{}');
 raise exception 'unauthorized';
 exception when insufficient_privilege then null; when others then if sqlerrm<>'DENIED' then raise;end if;end;
 result:=receipt_info(t,a,null,'receipt',o,null,'{}');
 k:=(result->>'survey')::uuid;
 assert k is not null and result->>'claim' is null;
 insert into point_programs values(t,true,10000);
 update orders set source='pos' where id=o;
 insert into point_sales(tenant_id,order_id,points,receipt_code) values(t,o,5,gen_random_uuid());
 result:=receipt_info(t,a,null,'receipt',o,null,'{}');
 assert (result->>'survey')::uuid=k and result->>'claim' is not null and result->>'points'='5';
 perform point_customer(t,'enroll',null,repeat('a',64),null,null,null);
 perform point_customer(t,'claim',repeat('a',64),null,null,(result->>'claim')::uuid,null);
 assert exists(select from point_sales where order_id=o and member_id is not null and receipt_code is null);
 result:=receipt_info(t,a,null,'receipt',o,null,'{}');
 assert (result->>'survey')::uuid=k and result->>'claim' is null;
 assert not answer_feedback(k,6,'invalid');
 assert answer_feedback(k,5,'bagus');
 assert not answer_feedback(k,1,'duplicate');
 assert exists(select from receipt_feedback where order_id=o and tenant_id=t and rating=5);
 assert not has_function_privilege('anon','answer_feedback(uuid,integer,text)','execute');
end $$;
