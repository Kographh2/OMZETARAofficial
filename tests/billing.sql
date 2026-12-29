-- Disposable database after 0034. auth.uid() reads test.uid.
do $$
declare u uuid:=gen_random_uuid(); t uuid; p uuid; i uuid:=gen_random_uuid(); r jsonb; e uuid; w uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(u,'test@example.test');
 perform set_config('test.uid',u::text,true);
 insert into plans(code,name,price_idr) values('growth','Growth',100000) on conflict(code) do update set price_idr=100000 returning id into p;
 t:=create_tenant_with_trial('Demo','teststore');
 assert not exists(select from licenses where tenant_id=t);
 begin
 perform billing_start(i,t,gen_random_uuid(),p,null,'FREE',0);
 raise exception 'Nonowner accepted';
 exception when insufficient_privilege then null;end;
 r:=billing_start(i,t,u,p,null,'FREE',0);
 assert r->>'state'='paid';
 assert exists(select from licenses where tenant_id=t and status='trial' and plan_id=p and expires_at=now()+interval '3 months');
 begin
 perform billing_start(gen_random_uuid(),t,u,p,null,'FREE',0);
 raise exception 'Duplicate trial';
 exception when unique_violation then null;end;
 i:=gen_random_uuid();
 r:=billing_start(i,t,u,p,null,'BRI',100000);
 assert billing_start(gen_random_uuid(),t,u,p,null,'BRI',100000)->>'id'=i::text;
 perform billing_ready(i,'{"expected":103000,"fee":3000,"code":"12345","contract":"test","partner":"a","live":true,"expires":"2035-01-01T00:00:00Z"}');
 begin
 perform billing_finish(i,'a','event',100,'test','12345','BRI');
 raise exception 'Wrong amount';
 exception when others then if sqlerrm<>'PAYMENT_MISMATCH' then raise;end if;end;
 perform billing_finish(i,'a','event',103000,'test','12345','BRI');
 perform billing_finish(i,'a','event',103000,'test','12345','BRI');
 assert (select count(*) from licenses where tenant_id=t)=2;
 select id into strict e from platform_finance_entries where category='license';
 begin
 perform platform_cashflow(u,'clear',e,100000,'proof');
 raise exception 'Nonadmin';
 exception when insufficient_privilege then null;end;
 insert into platform_admins(user_id,role) values(u,'platform_super_admin');
 perform platform_cashflow(u,'clear',e,100000,'proof');
 perform platform_cashflow(u,'reserve',w,90000,'bank');
 begin
 perform platform_cashflow(u,'reserve',gen_random_uuid(),11000,'bank');
 raise exception 'Overspend';
 exception when others then if sqlerrm<>'INSUFFICIENT' then raise;end if;end;
 perform platform_cashflow(u,'sent',w,0,'sent1');
 assert platform_balance(u)->>'sent'='90000';
 i:=gen_random_uuid();
 insert into orders(id,tenant_id,order_number,total_idr,platform_fee_idr) values(w,t,'VA01',50000,1000);
 perform billing_start(i,t,null,null,w,'BNI',50000);
 perform billing_ready(i,'{"expected":53500,"fee":3500,"code":"54321","contract":"test2","partner":"b","live":true,"expires":"2035-01-01T00:00:00Z"}');
 begin
 perform settle_order_payment(t,w,null,'cash',null,'cash','test',u,'{}');
 raise exception 'Cash allowed';
 exception when others then if sqlerrm<>'VA_ACTIVE' then raise;end if;end;
 perform billing_finish(i,'b','event',53500,'test2','54321','BNI');
 assert exists(select from payments where tenant_id=t and order_id=w and status='paid' and amount_idr=50000);
 assert platform_balance(u)->>'licenses'='100000';
 assert tenant_ledger_balance(t)=0;
 assert platform_balance(u)->>'fees'='1000';
 i:=gen_random_uuid();
 perform billing_start(i,t,u,p,null,'QRIS',100000);
 perform billing_ready(i,'{"expected":100000,"fee":700,"code":"QR","contract":"test3","partner":"a","live":true,"expires":"2035-01-01T00:00:00Z"}');
 perform billing_finish(i,'a','qr-event',100000,null,null,'QRIS');
 select id into strict e from platform_finance_entries where description='Lisensi online '||i;
 begin
 perform platform_cashflow(u,'clear',e,100000,'proof2');
 raise exception 'Merchant fee ignored';
 exception when others then if sqlerrm<>'NOT_CLEARABLE' then raise;end if;end;
 perform platform_cashflow(u,'clear',e,99300,'proof2');
 assert platform_balance(u)->>'cleared'='199300';
 perform platform_cashflow(u,'promo',gen_random_uuid(),0,'none');
 assert (select growth_months from platform_settings where id=1)=0;
 assert not has_function_privilege('authenticated','public.billing_finish(uuid,text,text,bigint,text,text,text)','execute');
end $$;
