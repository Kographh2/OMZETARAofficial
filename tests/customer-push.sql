-- Local isolated database only. Stub net.http_post and Vault before running.
do $$
declare t uuid; o uuid; tok uuid; j uuid; own text;
begin
 select id into t from tenants where slug='teststore';
 insert into orders(tenant_id,order_number,total_idr,source) values(t,'push-test',50000,'self_order') returning id, public_token into o,tok;
 assert init_customer_push('pub','test-priv','https://test.invalid')='pub';
 assert init_customer_push('replaced','other','https://other.invalid')='pub';
 assert not register_customer_push('otherstore',tok,'device','{}');
 assert register_customer_push('teststore',tok,'device','{}');
 assert register_customer_push('teststore',tok,'device','{}');
 assert (select count(*) from customer_push where order_id=o)=1;
 update orders set status='ready' where id=o;
 select id into strict j from customer_push_jobs;
 assert take_customer_push(j)->>'event'='ready';
 assert take_customer_push(j) is null;
 insert into queue_tickets(tenant_id,order_id,lane,business_day,num) values(t,o,'O',current_date,3);
 update queue_tickets set called_at=now() where order_id=o;
 select id into strict j from customer_push_jobs;
 assert take_customer_push(j)->>'number'='3';
 assert not has_function_privilege('authenticated','take_customer_push(uuid)','execute');
end $$;
