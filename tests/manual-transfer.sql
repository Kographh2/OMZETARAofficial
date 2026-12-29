-- Disposable database after tests/billing.sql and migration 0035.
do $$
declare a uuid; t uuid; w uuid; other uuid:=gen_random_uuid();
 img text:=encode(decode('ffd8ff'||repeat('00',40),'hex'),'base64');
begin
 select owner_user_id,id into strict a,t from tenants where slug='teststore';
 insert into tenant_finance_entries(tenant_id,entry_type,category,amount_idr,idempotency_key)
 values(t,'income','test',120000,'test-transfer');
 w:=(request_withdrawal(t,a,80000,'Bank','12345678','Test','first')->>'id')::uuid;
 assert withdrawal_totals(t,a)->>'reserved'='80000';
 begin
 perform request_withdrawal(t,a,50000,'Bank','12345678','Test','extra');
 raise exception 'Overdraw';
 exception when others then if sqlerrm<>'INSUFFICIENT_BALANCE' then raise; end if; end;
 perform review_withdrawal(w,a,'approve');
 begin
 perform review_withdrawal(w,a,'paid',null,'TRX-123',img,true);
 raise exception 'Skipped processing';
 exception when others then if sqlerrm<>'INVALID_STATUS' then raise;end if;end;
 perform review_withdrawal(w,a,'processing');
 begin
 perform review_withdrawal(w,a,'paid',null,'TRX-123',null,true);
 raise exception 'No proof';
 exception when others then if sqlerrm<>'INVALID_PROOF' then raise;end if;end;
 perform review_withdrawal(w,a,'paid',null,'TRX-123',img,true);
 assert transfer_receipt(w,a,t)=img and transfer_receipt(w,a,null)=img;
 assert transfer_receipt(w,other,t) is null and transfer_receipt(w,a,other) is null;
 assert withdrawal_totals(t,a)->>'reserved'='0' and tenant_ledger_balance(t)=40000;
 begin
 perform review_withdrawal(w,a,'paid',null,'TRX-123',img,true);
 raise exception 'Double paid';
 exception when others then if sqlerrm<>'INVALID_STATUS' then raise;end if;end;
 insert into tenant_finance_entries(tenant_id,entry_type,category,amount_idr,idempotency_key)
 values(t,'income','test',10000,'test-extra');
 w:=(request_withdrawal(t,a,50000,'Bank','12345678','Test','second')->>'id')::uuid;
 perform review_withdrawal(w,a,'approve');
 perform review_withdrawal(w,a,'processing');
 begin
 perform review_withdrawal(w,a,'paid',null,'trx-123',img,true);
 raise exception 'Reference reused';
 exception when others then if sqlerrm<>'DUPLICATE_REFERENCE' then raise;end if;end;
 perform review_withdrawal(w,a,'reject','Gagal di bank',null,null,true);
 assert withdrawal_totals(t,a)->>'reserved'='0' and tenant_ledger_balance(t)=50000;
 assert not has_function_privilege('service_role','public.apply_withdrawal_review(uuid,uuid,text,text,text)','execute');
end $$;
