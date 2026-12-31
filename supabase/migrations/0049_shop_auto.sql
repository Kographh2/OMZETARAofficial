begin;
-- Only the existing single POS main merchant may use the platform project.
-- Independent stores inherit their own POS project. Never match by a name or slug.
alter table shop_orders drop constraint shop_orders_method_check;
alter table shop_orders add constraint shop_orders_method_check check(method in ('qris','omzepay','alfamart','indomaret'));
alter table shop_intents add column channel text not null default 'QRIS' check(channel in ('QRIS','ALFAMART','INDOMARET')),
 add column contract text,add column payable bigint,add column fee bigint not null default 0 check(fee>=0);
create unique index shop_contract_once on shop_intents(partner,contract) where contract is not null;

create function public.shop_bind(t uuid, choice uuid default null, operator uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare owner uuid; candidates uuid[]; picked uuid;
begin
 select owner_id into owner from shop_stores where id=t and approved for update;
 if not found then return;end if;
 if exists(select from shop_issuers where tenant_id=t) then
   if choice is not null then raise exception 'ALREADY_LINKED';end if;
   return;
 end if;
 select array_agg(n.id) into candidates from tenants n join merchant_channels m on m.tenant_id=n.id
 where n.owner_user_id=owner and n.status='active';
 if choice is null then
   if cardinality(candidates) is distinct from 1 then return;end if;
   picked:=candidates[1];
 else
   if not exists(select from platform_admins where user_id=operator and role='platform_super_admin')
      or not coalesce(choice=any(candidates),false) then raise insufficient_privilege;end if;
   picked:=choice;
 end if;
 insert into shop_issuers(tenant_id,merchant,credit,destination) values(t,picked,false,'') on conflict do nothing;
 if found then
   insert into audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
   values(operator,picked,'shop.bind','omzeshop',t::text,jsonb_build_object('automatic',choice is null));
 elsif choice is not null then raise exception 'ALREADY_LINKED';end if;
end $$;
revoke all on function shop_bind(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function public.shop_sync_pos() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare t uuid;
begin
 if tg_table_name='shop_stores' then t:=new.id;
 elsif tg_table_name='tenants' then select id into t from shop_stores where owner_id=new.owner_user_id;
 else select s.id into t from shop_stores s join tenants n on n.owner_user_id=s.owner_id where n.id=new.tenant_id;end if;
 if t is not null then perform shop_bind(t);end if;
 return new;
end $$;
revoke all on function shop_sync_pos() from public,anon,authenticated,service_role;
create trigger shop_approved_sync after insert or update of approved on shop_stores for each row when(new.approved) execute function shop_sync_pos();
create trigger shop_channel_sync after insert on merchant_channels for each row execute function shop_sync_pos();
create trigger shop_owner_sync after update of owner_user_id,status on tenants for each row execute function shop_sync_pos();
select shop_bind(id) from shop_stores where approved;

create view public.shop_routes as
 select s.id as store,n.id as merchant,m.use_main,m.partner,i.credit,
 (m.web_qris and m.allow_qris and not c.qris) as qris,
 (m.allow_va and m.web_va and not c.retail) as retail,
 case when length(trim(ts.bank_name))>1 and trim(ts.bank_account_number) ~ '^[0-9]{6,32}$' and length(trim(ts.bank_account_name))>1
 then trim(ts.bank_name)||' '||right(trim(ts.bank_account_number),4) else nullif(i.destination,'') end as destination
 from shop_stores s join shop_accounts u on u.id=s.owner_id
 join shop_issuers i on i.tenant_id=s.id join tenants n on n.id=i.merchant and n.owner_user_id=s.owner_id
 join merchant_channels m on m.tenant_id=n.id left join tenant_settings ts on ts.tenant_id=n.id cross join channel_maintenance c
 where s.approved and not u.blocked and i.active and n.status='active';
revoke all on shop_routes from public,anon,authenticated,service_role;

drop function public.shop_prepare(uuid,uuid,uuid,uuid,bigint);
drop function public.shop_prepare_internal(uuid,uuid,uuid,uuid,bigint);
create function public.shop_checkout_prepare(a uuid,t uuid,sale_id uuid,request_key uuid,main_partner text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare o shop_orders; r shop_routes; i shop_intents; payee text; ch text;
begin
 perform 1 from shop_accounts where id=a and not blocked for update;
 if not found then raise insufficient_privilege;end if;
 select * into o from shop_orders where id=sale_id and tenant_id=t and buyer=a and state='pending' and method in ('qris','alfamart','indomaret') for update;
 if not found then raise exception 'ORDER';end if;
 ch:=upper(o.method);
 select * into r from shop_routes where store=t and (case when ch='QRIS' then qris else retail end);
 if not found then raise exception 'DISABLED';end if;
 payee:=case when r.use_main then main_partner else r.partner end;
 if nullif(trim(payee),'') is null or (not r.use_main and payee=main_partner) then raise exception 'ISSUER';end if;
 select * into i from shop_intents where sale=o.id;
 if found then
 if i.buyer<>a or i.tenant_id<>t or i.amount<>o.total or i.partner<>payee or i.channel<>ch or i.status<>'issued' or i.expires<=now() then raise exception 'PENDING_QR';end if;
 return jsonb_build_object('code',i.content,'expires',i.expires,'amount',coalesce(i.payable,i.amount),'channel',i.channel,'fee',i.fee);
 end if;
 if o.created_at<=now()-interval '30 minutes' then raise exception 'ORDER';end if;
 insert into shop_intents(ref,tenant_id,buyer,sale,request_id,amount,partner,channel)
 values(case when ch='QRIS' then 'OSQ'||replace(gen_random_uuid()::text,'-','') else 'OSR'||o.id::text end,t,a,o.id,request_key,o.total,payee,ch) returning * into i;
 return jsonb_build_object('merchant',r.merchant,'main',r.use_main,'partner',payee,'amount',o.total,'ref',i.ref,'channel',ch);
end $$;
revoke all on function shop_checkout_prepare(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function shop_checkout_prepare(uuid,uuid,uuid,uuid,text) to service_role;

create function public.shop_retail_issue(a uuid,reference text,content text,contract_in text,total bigint,cost bigint,expiry timestamptz)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update shop_intents set content=shop_retail_issue.content,contract=contract_in,payable=total,fee=cost,expires=expiry,status='issued'
 where buyer=a and ref=reference and status='creating' and channel in ('ALFAMART','INDOMARET')
 and shop_retail_issue.content ~ '^[A-Za-z0-9-]{3,64}$' and length(trim(contract_in)) between 1 and 200
 and total in (amount,amount+cost) and cost between 0 and 100000 and expiry>now() and expiry<=now()+interval '1 hour';
 return found;
end $$;
revoke all on function shop_retail_issue(uuid,text,text,text,bigint,bigint,timestamptz) from public,anon,authenticated;
grant execute on function shop_retail_issue(uuid,text,text,text,bigint,bigint,timestamptz) to service_role;
create function public.shop_confirm_order(reference text,issuer text,received bigint,event_key text,outcome text,ch text,code_in text,contract_in text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare i shop_intents; o shop_orders;
begin
 select * into i from shop_intents where ref=reference and partner=issuer and channel=ch for update;
 if not found or nullif(trim(event_key),'') is null or received is distinct from coalesce(i.payable,i.amount)
 or (ch<>'QRIS' and (i.contract is null or i.contract is distinct from contract_in or i.content is distinct from code_in)) then return false;end if;
 if outcome='refunded' then
 update shop_intents set status='reversed' where ref=reference;
 update shop_issuers set active=false where tenant_id=i.tenant_id;
 return true;
 end if;
 if outcome is distinct from 'paid' or i.status in ('paid','review','reversed') then return true;end if;
 if i.status<>'issued' then return false;end if;
 if i.sale is not null then
 select * into o from shop_orders where id=i.sale and tenant_id=i.tenant_id and buyer=i.buyer and method=lower(ch) and state='pending' and total=i.amount for update;
 if not found or i.expires<now() then
 update shop_intents set status='review',event_id=event_key where ref=reference;
 return true;
 end if;
 update shop_orders set paid_at=now(),state='packing' where id=i.sale;
 else
 insert into shop_credit(tenant_id,buyer,source,amount) values(i.tenant_id,i.buyer,i.ref,i.amount);
 end if;
 update shop_intents set paid_at=now(),event_id=event_key,status='paid' where ref=reference;
 return true;
end $$;

revoke all on function shop_confirm_order(text,text,bigint,text,text,text,text,text) from public,anon,authenticated;
grant execute on function shop_confirm_order(text,text,bigint,text,text,text,text,text) to service_role;
create or replace function public.shop_webhook(reference text,issuer text,received bigint,event_key text,outcome text)
returns boolean language sql security definer set search_path=public,pg_temp as $$
 select shop_confirm_order(reference,issuer,received,event_key,outcome,'QRIS',null,null)
$$;
create or replace function public.shop_expire() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare o shop_orders; item jsonb;
begin
 for o in select * from shop_orders where method in ('qris','alfamart','indomaret') and state='pending' and created_at<=now()-interval '30 minutes' and not exists(select from shop_intents i where i.sale=shop_orders.id and i.expires+interval '2 minutes'>now())
 order by created_at limit 50 for update skip locked loop
 update shop_rules set budget=budget+o.subsidy;
 for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update shop_products set stock=stock+(item->>'qty')::int where tenant_id=o.tenant_id and id=(item->>'id')::uuid;
 end loop;
 update shop_orders set state='cancelled' where id=o.id;
 end loop;
end $$;
revoke all on function public.shop_expire() from public,anon,authenticated,service_role;
create or replace function public.shop_state_v1(a uuid,staff boolean default false) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare me shop_accounts; own uuid; answer jsonb;
begin
 if staff and not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 select * into me from shop_accounts where id=a;
 if not staff and me.blocked then return '{"blocked":true}';end if;
 perform shop_expire();
 select id into own from shop_stores where owner_id=a;
 select jsonb_build_object(
 'me',case when me.id is not null then to_jsonb(me) end,'mine',own,
 'wallets',(select jsonb_agg(jsonb_build_object('store',i.store,'qris',i.qris,'retail',i.retail,'credit',i.credit,'balance',coalesce((select sum(c.amount) from shop_credit c where c.buyer=a and c.tenant_id=i.store),0))) from shop_routes i),
 'links',case when staff then (select jsonb_object_agg(s.id,jsonb_build_object('bound',i.merchant is not null,'active',r.store is not null,'bank',r.destination is not null,
 'choices',(select jsonb_agg(jsonb_build_object('id',n.id,'name',n.name,'main',m.use_main) order by n.name) from tenants n join merchant_channels m on m.tenant_id=n.id where n.owner_user_id=s.owner_id and n.status='active' and (i.merchant is null or n.id=i.merchant)))) from shop_stores s left join shop_issuers i on i.tenant_id=s.id left join shop_routes r on r.store=s.id where s.approved) end,
 'reviews',case when staff then (select jsonb_agg(jsonb_build_object('ref',i.ref,'amount',i.amount,'status',i.status,'store',i.tenant_id)) from shop_intents i where i.status in ('reversed','review') or (i.status='creating' and i.created_at<now()-interval '2 minutes')) end,
 'rules',(select to_jsonb(r) from shop_rules r),
 'stores',(select jsonb_agg(case when staff then to_jsonb(s) else to_jsonb(s)-'owner_id' end order by s.name)
 from shop_stores s join shop_accounts x on x.id=s.owner_id where staff or s.id=own or (s.approved and not x.blocked)),
 'products',(select jsonb_agg(to_jsonb(p) order by p.created_at desc) from shop_products p join shop_stores s on s.id=p.tenant_id join shop_accounts x on x.id=s.owner_id
 where staff or s.id=own or (s.approved and not x.blocked and p.visible)),
 'accounts',case when staff then (select jsonb_agg(to_jsonb(x)-'address'-'phone'-'postcode' order by x.created_at desc) from shop_accounts x) end,
 'orders',(select jsonb_agg(case when staff then to_jsonb(o)-'recipient'-'lat'-'lng' else to_jsonb(o) end || jsonb_build_object('qr_locked',exists(select from shop_intents i where i.sale=o.id)) order by o.created_at desc) from shop_orders o
 where o.method is not null and (staff or o.buyer=a or o.tenant_id=own or (o.courier=a and me.courier and o.state='transit'))),
 'ledger',(select jsonb_agg(to_jsonb(l) order by l.id desc) from shop_ledger l where l.live and (l.tenant_id=own or staff)),
 'payouts',(select jsonb_agg(to_jsonb(w) order by w.queue) from shop_payouts w where w.live and (w.tenant_id=own or staff))
 ) into answer;
 return answer;
end $$;
create or replace function public.shop_run_v1(a uuid,op text,p jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare me shop_accounts; s shop_stores; prod shop_products; rules shop_rules; o shop_orders; w shop_payouts;
 item jsonb; lines jsonb:='[]'; q int; grams_total int:=0; cost bigint:=0; freight bigint; subsidy_value bigint;
 target uuid:=(p->>'id')::uuid; result uuid; request_key uuid:=(p->>'key')::uuid;
 today date:=(now() at time zone 'Asia/Jakarta')::date; amt bigint;
 admin_op boolean:=op in('bind','block','approve','rider','rules','assign','payapprove','reject','sent');
begin
 if a is null then raise insufficient_privilege;end if;
 if admin_op then
 if not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 else
 if op='join' then
 insert into shop_accounts(id,name,email) select id,split_part(email,'@',1),email from auth.users where id=a on conflict(id) do nothing;
 end if;
 select * into me from shop_accounts where id=a for update;
 if me.id is null then raise exception 'LOGIN';end if; if me.blocked then raise exception 'BLOCKED';end if;
 select * into s from shop_stores where owner_id=a;
 end if;
 if op='join' then return a;
 elsif op='bind' then
 if not exists(select from shop_stores where id=target and approved) then raise exception 'STORE';end if;
 perform shop_bind(target,(p->>'merchant')::uuid,a);
 elsif op='profile' then
 update shop_accounts set name=p->>'name',phone=p->>'phone',city=p->>'city',postcode=p->>'postcode',address=p->>'address' where id=a;
 elsif op='store' then
 insert into shop_stores(owner_id,slug,name,city,description) values(a,p->>'slug',p->>'name',p->>'city',p->>'description')
 on conflict(owner_id) do update set name=excluded.name,city=excluded.city,description=excluded.description,approved=false returning id into result;
 elsif op='product' then
 if s.id is null then raise insufficient_privilege;end if;
 insert into shop_products(id,tenant_id,name,description,category,image,price,grams,stock,discount,visible)
 values(coalesce(target,gen_random_uuid()),s.id,p->>'name',p->>'description',p->>'category',p->>'image',(p->>'price')::int,(p->>'grams')::int,(p->>'stock')::int,(p->>'discount')::int,(p->>'visible')::boolean)
 on conflict(id) do update set name=excluded.name,description=excluded.description,category=excluded.category,image=excluded.image,price=excluded.price,grams=excluded.grams,stock=excluded.stock,discount=excluded.discount,visible=excluded.visible
 where shop_products.tenant_id=s.id and shop_products.stock=(p->>'before')::int returning id into result;
 if result is null then raise exception 'STALE';end if;
 elsif op='buy' then
 select id into result from shop_orders where method is not null and buyer=a and request_id=request_key;
 if found then return result;end if;
 if (select count(*) from shop_orders where method is not null and buyer=a and state='pending')>=10 then raise exception 'PENDING';end if;
 if me.phone='' or me.address='' or me.city='' or me.postcode='' then raise exception 'ADDRESS';end if;
 if jsonb_array_length(p->'items') not between 1 and 50 then raise invalid_parameter_value;end if;
 select * into rules from shop_rules where id for update;
 select st.* into s from shop_stores st join shop_accounts x on x.id=st.owner_id where st.id=target and st.approved and not x.blocked and st.owner_id<>a for share of st;
 if not found then
 if exists(select from shop_stores where id=target and owner_id=a) then raise exception 'SELF';end if;
 raise exception 'STORE';end if;
 if not exists(select from shop_routes r where r.store=s.id and
 ((p->>'method'='qris' and r.qris) or (p->>'method' in ('alfamart','indomaret') and r.retail)
 or (p->>'method'='omzepay' and r.credit))) then raise exception 'DISABLED';end if;
 for item in select value from jsonb_array_elements(p->'items') order by value->>'id' loop
 q:=(item->>'qty')::int;
 select * into prod from shop_products where id=(item->>'id')::uuid and tenant_id=s.id and visible for update;
 if not found or q not between 1 and 99 or q>prod.stock then raise exception 'STOCK';end if;
 if (p->>'carrier')='Lokal' and lower(s.city)<>lower(me.city) then raise exception 'CITY';end if;
 amt:=prod.price-(prod.price::bigint*prod.discount/100);
 cost:=cost+amt*q;
 grams_total:=grams_total+prod.grams*q;
 lines:=lines||jsonb_build_object('id',prod.id,'name',prod.name,'price',amt,'qty',q,'image',prod.image);
 update shop_products set stock=stock-q where id=prod.id;
 end loop;
 freight:=((grams_total+999)/1000)::bigint*case p->>'carrier' when 'JNE' then rules.jne when 'J&T' then rules.jnt when 'Lokal' then rules.local_rate end;
 subsidy_value:=least(cost*rules.promo/100,rules.cap,rules.budget);
 if cost+freight+50-subsidy_value is distinct from (p->>'expected')::bigint then raise exception 'STALE';end if;
 if p->>'method'<>'omzepay' and cost+freight+50-subsidy_value not between 100 and 10000000 then raise exception 'QR_LIMIT';end if;
 update shop_rules set budget=budget-subsidy_value;
 insert into shop_orders(method,tenant_id,request_id,buyer,recipient,items,goods,grams,shipping,carrier,subsidy)
 values(p->>'method',s.id,request_key,a,jsonb_build_object('name',me.name,'phone',me.phone,'address',me.address,'city',me.city,'postcode',me.postcode),lines,cost,grams_total,freight,p->>'carrier',subsidy_value) returning id into result;
 if p->>'method'='omzepay' then
 amt:=cost+freight+50-subsidy_value;
 if amt>(select coalesce(sum(amount),0) from shop_credit where tenant_id=s.id and buyer=a) then raise exception 'CREDIT';end if;
 insert into shop_credit(tenant_id,buyer,sale,amount) values(s.id,a,result,-amt);
 update shop_orders set state='packing',paid_at=now() where id=result;
 end if;
 elsif op in ('cancel','ship','finish','assign','gps') then
 select * into o from shop_orders where id=target and method is not null for update;
 if not found then raise exception 'ORDER';end if;
 if op='cancel' and o.state='pending' and not exists(select from shop_intents where sale=o.id) and (o.buyer=a or o.tenant_id=s.id) then
 update shop_rules set budget=budget+o.subsidy;
 for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update shop_products set stock=stock+(item->>'qty')::int where id=(item->>'id')::uuid and tenant_id=o.tenant_id;
 end loop;
 update shop_orders set state='cancelled' where id=o.id;
 elsif op='ship' and o.tenant_id=s.id and s.approved and o.state='packing'
 and exists(select from shop_issuers where tenant_id=o.tenant_id and active)
 and (exists(select from shop_intents where sale=o.id and status='paid' and amount=o.total)
 or exists(select from shop_credit where sale=o.id and amount=-o.total)) then
 if o.carrier<>'Lokal' and nullif(trim(p->>'tracking'),'') is null then raise invalid_parameter_value;end if;
 update shop_orders set tracking=p->>'tracking',state='transit' where id=o.id;
 elsif op='assign' and o.state='transit' and o.carrier='Lokal' and exists(select from shop_accounts where id=(p->>'courier')::uuid and courier and not blocked and id<>o.buyer) then
 update shop_orders set courier=(p->>'courier')::uuid,lat=null,lng=null,located=null where id=o.id;
 elsif op='gps' and o.state='transit' and o.courier=a and me.courier then
 update shop_orders set lat=(p->>'lat')::float8,lng=(p->>'lng')::float8,located=now() where id=o.id;
 elsif op='finish' and o.state='transit' and o.buyer=a and o.paid_at is not null then
 update shop_orders set state='completed',completed_at=now(),lat=null,lng=null,located=null where id=o.id;
 if not exists(select from shop_issuers where tenant_id=o.tenant_id and active)
 or not (exists(select from shop_intents where sale=o.id and status='paid' and amount=o.total) or exists(select from shop_credit where sale=o.id and amount=-o.total)) then raise exception 'ORDER';end if;
 insert into shop_ledger(tenant_id,sale,kind,amount) values(o.tenant_id,o.id,'sale',greatest(o.subsidy-o.fee,0));
 else raise insufficient_privilege;end if;

 elsif op='withdraw' then
 select * into s from shop_stores where owner_id=a and approved for update;
 if not found then raise insufficient_privilege;end if;
 select id into result from shop_payouts where live and request_id=request_key and tenant_id=s.id;
 if found then return result;end if;
 if not exists(select from shop_routes where store=s.id and destination is not null) then raise exception 'BANK';end if;
 amt:=(p->>'amount')::bigint;
 if amt<=0 or amt>(select coalesce(sum(amount),0) from shop_ledger where live and tenant_id=s.id) then raise exception 'BALANCE';end if;
 insert into shop_payouts(tenant_id,amount,request_id,destination,due) values(s.id,amt,request_key,(select destination from shop_routes where store=s.id),shop_next_day(today)) returning id into result;
 insert into shop_ledger(tenant_id,payout,kind,amount) values(s.id,result,'hold',-amt);
 elsif op in ('payapprove','reject','sent') then
 perform pg_advisory_xact_lock(4400432);
 select * into w from shop_payouts where live and id=target and state in ('queued','approved') for update;
 if not found then raise insufficient_privilege;end if;
 if op='reject' then
 update shop_payouts set state='rejected' where id=w.id;
 insert into shop_ledger(tenant_id,payout,kind,amount) values(w.tenant_id,w.id,'release',w.amount);
 else
 if extract(isodow from today)>5 or today<w.due then raise exception 'WORKDAY';end if;
 if exists(select from shop_payouts where live and state in ('queued','approved') and queue<w.queue) then raise exception 'FIFO';end if;
 if not exists(select from shop_stores st join shop_issuers si on si.tenant_id=st.id and si.active join shop_accounts u on u.id=st.owner_id where st.id=w.tenant_id and not u.blocked and st.approved) then raise insufficient_privilege;end if;
 if not exists(select from shop_routes where store=w.tenant_id and destination=w.destination) then raise exception 'BANK';end if;
 if op='payapprove' and w.state='queued' then update shop_payouts set state='approved' where id=w.id;
 elsif op='sent' and w.state='approved' and length(trim(p->>'ref'))>=5 then update shop_payouts set state='sent',ref=lower(trim(p->>'ref')) where id=w.id;
 else raise insufficient_privilege;end if;
 end if;
 elsif op='block' then update shop_accounts set blocked=(p->>'enabled')::boolean where id=target;
 elsif op='rider' then update shop_accounts set courier=(p->>'enabled')::boolean where id=target;
 elsif op='approve' then update shop_stores set approved=(p->>'enabled')::boolean where id=target;
 elsif op='rules' then
 update shop_rules set jne=(p->>'jne')::int,jnt=(p->>'jnt')::int,local_rate=(p->>'local_rate')::int,promo=(p->>'promo')::int,cap=(p->>'cap')::int,budget=(p->>'budget')::bigint where budget=(p->>'before')::bigint;
 if not found then raise exception 'STALE';end if;
 else raise invalid_parameter_value;end if;
 if op<>'gps' then
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(a,'shop.'||op,'omzeshop',coalesce(result,target,a)::text,jsonb_build_object('version','1.0'));
 end if;
 return coalesce(result,target,a);
end $$;
alter table omzepay_config add column revision uuid not null default gen_random_uuid();
alter function public.omzepay_state(uuid,boolean) rename to omzepay_state_internal;
revoke all on function omzepay_state_internal(uuid,boolean) from service_role;
create function public.omzepay_state(a uuid,staff boolean) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
 result:=omzepay_state_internal(a,staff);
 if staff then
   return result||jsonb_build_object('config',(select jsonb_build_object('revision',revision,'deposits',deposits,'withdrawals',withdrawals) from omzepay_config));
 end if;
 return result;
end $$;

create function public.omzepay_settings(a uuid,expected uuid,topup boolean,payout boolean,confirmed boolean)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare prior omzepay_config;
begin
 if not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 select * into prior from omzepay_config where revision=expected for update;
 if not found then raise exception 'STALE';end if;
 if ((topup and not prior.deposits) or (payout and not prior.withdrawals)) and confirmed is not true then raise insufficient_privilege;end if;
 update omzepay_config set deposits=topup,withdrawals=payout,revision=gen_random_uuid() where singleton;
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(a,'omzepay.settings','omzepay',expected::text,jsonb_build_object('deposits',topup,'withdrawals',payout,'confirmed',confirmed));
 return true;
end $$;
revoke all on function omzepay_state(uuid,boolean),omzepay_settings(uuid,uuid,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function omzepay_state(uuid,boolean),omzepay_settings(uuid,uuid,boolean,boolean,boolean) to service_role;
commit;
