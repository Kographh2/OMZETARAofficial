-- Disposable database after display-roles, split fixtures and 0032.
do $$
declare m public.qris_monitors; o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); v jsonb;
begin
 select * into strict m from qris_monitors where viewer_hash='payment-view';
 insert into orders(id,tenant_id,branch_id,total_idr,source,status)
 values(o,m.tenant_id,m.branch_id,15000,'pos','pending');
 insert into order_items(id,tenant_id,order_id,product_name_snapshot,quantity,line_total_idr) values
 (gen_random_uuid(),m.tenant_id,o,'Kopi',2,15000),
 (gen_random_uuid(),gen_random_uuid(),o,'Other tenant',1,5000),
 (gen_random_uuid(),m.tenant_id,gen_random_uuid(),'Other sale',1,2000);
 insert into payments(id,tenant_id,order_id,status,provider,payment_method,metadata,amount_idr,cash_portion_idr,split_actor)
 values(p,m.tenant_id,o,'created','binderpay','qris',jsonb_build_object('app_branch_id',m.branch_id,'app_tenant_id',m.tenant_id,'desktop_qris',true,'environment','sandbox',
 'qris',jsonb_build_object('provider_amount_idr',10000,'expires_at',now()+interval '10 minutes','content','demo')),10000,5000,m.actor_id);
 update payments set status='awaiting_customer' where id=p;
 update qris_monitors set payment_id=p,pulse_at=now() where id=m.id;
 v:=qris_monitor_read('payment-view');
 if v->'lines' is distinct from '[{"name":"Kopi","count":2,"amount":15000}]'::jsonb
 or v->>'cash'<>'5000' or v->>'amount'<>'10000' then raise exception 'Wrong receipt %',v;end if;
 update orders set status='cancelled' where id=o;
 assert not (qris_monitor_read('payment-view')?'lines');
 assert qris_monitor_read('invalid') is null;
end $$;
