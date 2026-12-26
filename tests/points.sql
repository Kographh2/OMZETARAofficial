do $$
declare t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
 h text:=repeat('a',64); k text:=repeat('b',64); oid uuid; pos uuid:=gen_random_uuid(); m uuid; claim uuid; reward uuid; pass text;
begin
 insert into tenants(id,slug) values(t,'contoh');
 insert into tenant_memberships values(t,a,'tenant_admin',true);
 insert into auth.users values(u);
 perform point_staff(t,a,null,'config',null,null,'{"rate":5000,"enabled":true}');
 perform point_staff(t,a,null,'add',null,null,'{"title":"Teh","cost":3}');
 select id into reward from point_rewards where tenant_id=t;
 perform point_customer(t,'enroll',null,h,null,null,null);
 select member_id into m from point_devices where device_hash=h;
 oid:=(customer_checkout(t,'{"idempotencyKey":"ORD-1"}',h,true)->>'order_id')::uuid;
 assert point_balance(t,m)=0;
 begin
  perform match_counter_order(t,a,null,'ORD-1','advance:pending',oid);
  raise exception 'advance accepted';
 exception when others then assert sqlerrm='NOT_PAID',sqlerrm; end;
 if to_char(now() at time zone 'Asia/Jakarta','MMDD') between '1223' and '1227' then
  perform match_counter_order(t,a,null,'ORD-1','match',oid);
  assert exists(select from counter_orders where order_id=oid and verified_by=a);
 end if;
 insert into payments values(t,oid,'qris','paid','{}');
 update orders set paid_at=now() where id=oid;
 perform match_counter_order(t,a,null,'ORD-1','advance:pending',oid);
 assert point_balance(t,m)=3;
 insert into orders(id,tenant_id,source,total_idr,paid_at) values(pos,t,'pos',10999,now());
 insert into payments values(t,pos,'cash','paid','{}');
 claim:=(point_staff(t,a,null,'receipt',pos,null,'{}')->>'claim')::uuid;
 perform point_customer(t,'claim',h,null,null,claim,null);
 begin
  perform point_customer(t,'claim',h,null,null,claim,null);
  raise exception 'replay';
 exception when others then assert sqlerrm='CLAIM_INVALID',sqlerrm; end;
 assert point_balance(t,m)=5;
 pass:=point_customer(t,'pass',h,null,null,null,reward)->>'pass';
 perform point_staff(t,a,null,'preview',null,pass,'{}');
 perform point_staff(t,a,null,'redeem',null,pass,'{}');
 begin
  perform point_staff(t,a,null,'redeem',null,pass,'{}');
  raise exception 'replay';
 exception when others then assert sqlerrm='PASS_INVALID',sqlerrm; end;
 assert (point_customer(t,'login',h,k,u,null,null)->>'balance')::int=2;
 assert not exists(select from point_devices where device_hash=h);
 update orders set refunded_at=now() where id=pos;
 assert (point_customer(t,'read',k,null,null,null,null)->>'balance')::int=0;
 pos:=gen_random_uuid();
 insert into orders(id,tenant_id,source,total_idr,paid_at) values(pos,t,'pos',10000,now());
 insert into payments values(t,pos,'cash','paid','{}');
 pass:=point_customer(t,'pass',k,null,null,null,null)->>'pass';
 perform point_staff(t,a,null,'attach',pos,pass,'{}');
 assert (point_customer(t,'read',k,null,null,null,null)->>'balance')::int=2;
 assert point_staff(t,a,null,'receipt',pos,null,'{}')->>'claim' is null;
 update tenant_memberships set role='cashier' where user_id=a;
 begin
  perform point_staff(t,a,null,'config',null,null,'{"enabled":false,"rate":1}');
  raise exception 'non-admin changed settings';
 exception when others then assert sqlerrm='DENIED',sqlerrm; end;
 begin
  perform point_staff(gen_random_uuid(),a,null,'receipt',pos,null,'{}');
  raise exception 'cross tenant';
 exception when others then assert sqlerrm='DENIED',sqlerrm; end;
end $$;
