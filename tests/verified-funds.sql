-- After billing.sql, merchant-channels.sql and payment-care.sql in an isolated database.
do $$
declare t uuid; a uuid; o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();w uuid;
begin
 select id,owner_user_id into strict t,a from tenants where slug='teststore';
 insert into tenant_finance_entries(tenant_id,entry_type,category,amount_idr,idempotency_key) values(t,'income','manual',5000000,'fake');
 assert tenant_ledger_balance(t)=49000, 'Only the verified 50000 VA less 1000 platform fee';
 begin
 perform request_withdrawal(t,a,50000,'Bank','12345678','Test','manual');
 raise exception 'manual income accepted';
 exception when others then if sqlerrm<>'INSUFFICIENT_BALANCE' then raise; end if;end;
 insert into orders(id,tenant_id,order_number,total_idr,platform_fee_idr,paid_at) values(o,t,'QR009',100000,1000,now());
 insert into payments(id,tenant_id,order_id,provider,provider_reference,idempotency_key,amount_idr,status,payment_method,paid_at,metadata)
 values(p,t,o,'binderpay','test-qr','q1',100000,'paid','cash',now(),'{"environment":"production","qris":{"fee_amount_idr":700,"provider_amount_idr":100000},"event_id":"test-paid","paid_amount_idr":100000}');
 assert tenant_ledger_balance(t)=49000;
 assert platform_balance(a)->>'cleared'='199300';
 insert into platform_finance_entries(entry_type,category,amount_idr,description,reference_type,reference_id,idempotency_key)
 values('income','order_fee',1000,'Unverified payment','order',o,'fake-fee');
 begin
 perform platform_cashflow(a,'clear',(select id from platform_finance_entries where idempotency_key='fake-fee'),1000,'invalid-proof');
 raise exception 'Cash fee accepted';
 exception when others then if sqlerrm<>'NOT_CLEARABLE' then raise;end if;end;
 update payments set payment_method='qris' where id=p;
 assert tenant_ledger_balance(t)=49000;
 insert into payment_webhook_events(provider,provider_event_id,provider_reference,processing_status,redacted_payload) values('binderpay','test-paid','test-qr','processed','{"result":"PAID","amount_idr":100000}');
 assert tenant_ledger_balance(t)=147300;
 update payments set metadata=jsonb_set(metadata,'{environment}','"sandbox"') where id=p;
 assert tenant_ledger_balance(t)=49000;
 update payments set metadata=jsonb_set(metadata,'{environment}','"production"') where id=p;
 assert exists(select from verified_platform_income where description='Unverified payment');
 w:=(request_withdrawal(t,a,120000,'Bank','12345678','Test','valid')->>'id')::uuid;
 perform review_withdrawal(w,a,'approve');
 perform review_withdrawal(w,a,'processing');
 update orders set refunded_at=now() where id=o;
 begin
 perform review_withdrawal(w,a,'paid',null,'REF-987',encode(decode('ffd8ff'||repeat('00',50),'hex'),'base64'),true);
 raise exception 'refunded funds paid';
 exception when others then if sqlerrm<>'INSUFFICIENT_BALANCE' then raise; end if;end;
 assert not exists(select from transfer_receipts where withdrawal_id=w);
 assert not exists(select from verified_platform_income where description='Unverified payment');
 assert (select balance<reserved from withdrawal_coverage where tenant_id=t);
end $$;
