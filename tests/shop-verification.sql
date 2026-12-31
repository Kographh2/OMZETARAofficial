-- Isolated fixtures only. Requires an admin and at least one plan.
begin;
do $$
declare a uuid; u uuid:=gen_random_uuid(); t uuid; st uuid; l uuid; invoice uuid:=gen_random_uuid(); rev uuid;
begin
 select user_id into strict a from public.platform_admins limit 1;
 insert into auth.users(id,email,email_confirmed_at) values(u,'review@example.test',now());
 insert into profiles(id,display_name) values(u,'Uji') on conflict do nothing;
 insert into tenants(owner_user_id,name,slug) values(u,'Uji','review-only') returning id into t;
 insert into tenant_memberships(tenant_id,user_id,role) values(t,u,'tenant_admin') on conflict(tenant_id,user_id) do update set role='tenant_admin',is_active=true;
 perform shop_run_v1(u,'join','{}');
 st:=shop_run_v1(u,'store','{"name":"Toko uji","slug":"toko-ujiverifikasi","city":"Solo","description":""}');
 assert not (select approved from shop_stores where id=st);
 assert not (shop_state_v1(u,false)?'reviewPolicy');
 assert not (shop_state_v1(null,false)?'decisions');
 assert not has_function_privilege('service_role','shop_run_before_review(uuid,text,jsonb)','execute');
 begin perform shop_run_v1(u,'product','{}');raise exception 'pending';exception when others then assert sqlerrm='VERIFYING';end;
 begin perform shop_run_v1(u,'approve',jsonb_build_object('id',st,'enabled',true));raise exception 'owner approved';exception when insufficient_privilege then null;end;
 insert into licenses(tenant_id,plan_id,status,source,amount_idr,activated_by,paid_period_start,paid_period_end,expires_at)
 select t,id,'trial','trial',0,a,now()-interval '1 day',now()+interval '1 month',now()+interval '1 month' from plans limit 1 returning id into l;
 assert l is not null;
 update shop_verifications set next_check=now() where store=st;
 perform shop_state_v1(u,false);
 assert not (select approved from shop_stores where id=st);
 update licenses set status='active',source='online',amount_idr=50000,payment_reference=invoice::text where id=l;
 update shop_verifications set next_check=now() where store=st;
 perform shop_state_v1(u,false);
 assert not (select approved from shop_stores where id=st);
 insert into billing_orders(id,tenant_id,plan_id,state,live,partner,paid_at,amount,channel)
 select invoice,t,plan_id,'paid',true,'provider',now(),50000,'QRIS' from licenses where id=l;
 insert into billing_events(partner,event,invoice) values('provider','unique-review',invoice);
 update tenant_memberships set role='cashier' where tenant_id=t;
 update shop_verifications set next_check=now() where store=st;
 perform shop_state_v1(u,false);
 assert not (select approved from shop_stores where id=st);
 update tenant_memberships set role='tenant_admin' where tenant_id=t;
 update shop_verifications set next_check=now() where store=st;
 perform shop_state_v1(u,false);
 assert (select approved from shop_stores where id=st);
 assert (shop_state_v1(a,true)->'decisions'->>st::text)='automatic';
 perform shop_run_v1(a,'approve',jsonb_build_object('id',st,'enabled',false));
 perform shop_review_due(null);
 assert not (select approved from shop_stores where id=st);
 assert (select decision from shop_verifications where store=st)='held';
 update shop_verifications set decision='pending',submitted=now()-interval '6 minutes',next_check=now() where store=st;
 perform shop_review_due(null);
 assert (select decision from shop_verifications where store=st)='manual';
 select revision into rev from shop_review_policy;
 begin perform shop_run_v1(u,'reviewPolicy',jsonb_build_object('enabled',false,'revision',rev));raise exception 'owner policy';exception when insufficient_privilege then null;end;
 perform shop_run_v1(a,'reviewPolicy',jsonb_build_object('enabled',false,'revision',rev));
 assert not (select enabled from shop_review_policy);
end $$;
rollback;
