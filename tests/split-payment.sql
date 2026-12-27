do $$
declare t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); result jsonb;
 owner_id uuid:=gen_random_uuid(); product uuid:=gen_random_uuid(); material uuid:=gen_random_uuid();
begin
 insert into tenants values(t,'Store','store','active',true);
 insert into profiles values(a);
 insert into branches values(b,t,true,'Branch');
 insert into tenant_memberships values(t,a,'cashier',true);
 insert into staff_profiles(tenant_id,user_id,branch_id,is_active) values(t,a,b,true);
 insert into licenses values(t,'active',now()+interval '1 day');
 perform pos_operations(t,b,a,jsonb_build_object('action','open','id',s,'amount',20000));
 insert into orders(id,tenant_id,branch_id,created_by,total_idr,source) values(o,t,b,a,15000,'pos');
 insert into tenant_memberships values(t,owner_id,'tenant_admin',true);
 perform set_config('test.admin_tenant',t::text,true);
 insert into products(id,tenant_id,name) values(product,t,'Kopi');
 insert into order_items(id,tenant_id,order_id,product_id,quantity,product_name_snapshot) values(gen_random_uuid(),t,o,product,2,'Kopi');
 perform record_operation(t,owner_id,'ingredient',jsonb_build_object('id',material,'unit','g','name','Biji kopi','stock',1000,'qty',1000,'amount',100000));
 perform record_operation(t,owner_id,'recipe',jsonb_build_object('id',product,'ingredient',material,'qty',15));
 insert into payments(id,tenant_id,order_id,status,provider,provider_reference,payment_method,metadata,amount_idr,cash_portion_idr,split_actor)
 values(p,t,o,'created','binderpay','unit-ref','qris',jsonb_build_object('app_branch_id',b,'app_tenant_id',t,'desktop_qris',true,'environment','production','qris',jsonb_build_object('provider_amount_idr',10000)),10000,5000,a);
 update payments set status='awaiting_customer' where id=p;
 result:=pos_operations(t,b,a,jsonb_build_object('action','close','id',s,'amount',20000,'expected',20000));
 if result->>'conflict' is null then raise exception 'Close allowed with pending split'; end if;
 begin
 perform settle_order_payment(t,o,p,'binderpay','unit-ref','qris','test1',null,'{"paid_amount_idr":9999}');
 raise exception 'Incorrect amount accepted';
 exception when others then if sqlerrm<>'INVALID_SPLIT_CONFIRMATION' then raise; end if; end;
 if exists(select from orders where id=o and paid_at is not null) then raise exception 'Premature settlement';end if;
 for n in 1..2 loop
 perform settle_order_payment(t,o,p,'binderpay','unit-ref','qris','test2',null,'{"paid_amount_idr":10000}');
 end loop;
 if (select sum(amount_idr) from tenant_finance_entries where tenant_id=t) is distinct from 15000::numeric then raise exception 'Income mismatch'; end if;
 result:=operations_report(t,current_date-1,current_date+1);
 if result->>'sales' is distinct from '15000' or (result->>'cost')::numeric is distinct from 3000::numeric
  or (result#>>'{ingredients,0,stock}')::numeric is distinct from 970::numeric then raise exception 'Report mismatch %',result; end if;
 if jsonb_array_length(pos_operations(t,b,a,'{}')->'tickets') is distinct from 1 then raise exception 'Kitchen missing order'; end if;
 if (select expected from pos_shifts where id=s) is distinct from 25000::bigint then raise exception 'Shift mismatch'; end if;
 perform pos_operations(t,b,a,jsonb_build_object('action','close','id',s,'amount',25000,'expected',25000));
 if not exists(select from pos_shifts where id=s and closed_at is not null) then raise exception 'Close failed'; end if;
 update orders set refunded_at=now() where id=o;
 result:=operations_report(t,current_date-1,current_date+1);
 if result->>'sales' is distinct from '0' or (result#>>'{ingredients,0,stock}')::numeric is distinct from 1000::numeric then raise exception 'Refund mismatch';end if;
end $$;
