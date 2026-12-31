begin;
-- Preserve historical records but never treat old orders or balances as verified money.
alter table public.shop_orders add column method text check(method in ('qris','omzepay'));
alter table public.shop_ledger add column live boolean not null default false;
alter table public.shop_payouts add column live boolean not null default false;
alter table public.shop_ledger alter column live set default true;
alter table public.shop_payouts alter column live set default true;
update public.shop_rules set budget=0,promo=0,cap=0;
create table public.shop_issuers(
 tenant_id uuid primary key references public.shop_stores, merchant uuid unique not null references public.merchant_channels,
 credit boolean not null, active boolean not null default true, destination text not null
);
create table public.shop_intents(
 ref text primary key default ('OSQ'||replace(gen_random_uuid()::text,'-','')),
 tenant_id uuid not null references public.shop_stores, buyer uuid not null references public.shop_accounts,
 sale uuid unique references public.shop_orders, request_id uuid not null, unique(buyer,request_id),
 amount bigint not null check(amount between 100 and 10000000), partner text not null,
 content text, expires timestamptz not null default now()+interval '35 minutes',
 status text not null default 'creating' check(status in ('creating','issued','paid','review','reversed')),
 event_id text unique, paid_at timestamptz,created_at timestamptz default now()
);
create table public.shop_credit(
 tenant_id uuid not null references public.shop_stores,buyer uuid not null references public.shop_accounts,
 source text unique references public.shop_intents,sale uuid unique references public.shop_orders,amount bigint not null,
 created_at timestamptz default now(),check((source is not null and sale is null and amount>0) or (source is null and sale is not null and amount<0))
);
create index shop_credit_balance on public.shop_credit(tenant_id,buyer);
alter table public.shop_issuers enable row level security;
alter table public.shop_intents enable row level security;
alter table public.shop_credit enable row level security;
revoke all on public.shop_issuers,public.shop_intents,public.shop_credit from public,anon,authenticated,service_role;

create function public.shop_prepare(a uuid,t uuid,sale_id uuid,request_key uuid,deposit bigint)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare i shop_intents; o shop_orders; channel merchant_channels; issuer shop_issuers; amount_due bigint;
begin
 perform 1 from shop_accounts where id=a and not blocked for update;
 if not found then raise insufficient_privilege;end if;
 select x.* into issuer from shop_issuers x join shop_stores s on s.id=x.tenant_id join shop_accounts u on u.id=s.owner_id
 where x.active and s.approved and not u.blocked and s.owner_id<>a and s.id=t for share of x;
 if not found then raise exception 'ISSUER';end if;
 select * into channel from merchant_channels where tenant_id=issuer.merchant and allow_qris and web_qris and not use_main;
 if not found or not exists(select from channel_maintenance where not qris) then raise exception 'DISABLED';end if;
 if sale_id is not null then
 select * into o from shop_orders where id=sale_id and buyer=a and tenant_id=t and state='pending' and method='qris' for update;
 if not found then raise exception 'ORDER';end if;
 amount_due:=o.total;
 else
 if not issuer.credit or deposit not between 10000 and 1000000 then raise exception 'DEPOSIT';end if;
 amount_due:=deposit;
 end if;
 select * into i from shop_intents where buyer=a and ((sale_id is not null and sale=sale_id) or request_id=request_key);
 if found then
 if i.tenant_id<>t or i.sale is distinct from sale_id or i.amount<>amount_due or i.status<>'issued' or i.expires<=now() then raise exception 'PENDING_QR';end if;
 return jsonb_build_object('qr',i.content,'expires',i.expires,'amount',i.amount);
 end if;
 if sale_id is not null and o.created_at<=now()-interval '30 minutes' then raise exception 'ORDER';end if;
 insert into shop_intents(tenant_id,buyer,sale,request_id,amount,partner) values(t,a,sale_id,request_key,amount_due,channel.partner) returning * into i;
 return jsonb_build_object('merchant',issuer.merchant,'partner',channel.partner,'amount',i.amount,'ref',i.ref);
end $$;

create function public.shop_issue(a uuid,reference text,qr text,expiry timestamptz) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update shop_intents set content=qr,expires=expiry,status='issued'
 where ref=reference and buyer=a and status='creating' and length(qr) between 10 and 4096 and expiry>now() and expiry<=now()+interval '1 hour';
 return found;
end $$;

create function public.shop_webhook(reference text,issuer text,received bigint,event_key text,outcome text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare i shop_intents; o shop_orders;
begin
 select * into i from shop_intents where ref=reference and partner=issuer for update;
 if not found or event_key is null or received is distinct from i.amount then return false;end if;
 if outcome='refunded' then
 update shop_intents set status='reversed' where ref=reference;
 update shop_issuers set active=false where tenant_id=i.tenant_id;
 return true;
 end if;
 if outcome is distinct from 'paid' or i.status in ('paid','review','reversed') then return true;end if;
 if i.sale is not null then
 select * into o from shop_orders where id=i.sale and tenant_id=i.tenant_id and buyer=i.buyer and method='qris' and state='pending' and total=i.amount for update;
 if not found then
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
revoke all on function public.shop_prepare(uuid,uuid,uuid,uuid,bigint),public.shop_issue(uuid,text,text,timestamptz),public.shop_webhook(text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.shop_prepare(uuid,uuid,uuid,uuid,bigint),public.shop_issue(uuid,text,text,timestamptz),public.shop_webhook(text,text,bigint,text,text) to service_role;
create or replace function public.shop_expire() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare o shop_orders; item jsonb;
begin
 for o in select * from shop_orders where method='qris' and state='pending' and created_at<=now()-interval '30 minutes' and not exists(select from shop_intents i where i.sale=shop_orders.id and i.expires+interval '2 minutes'>now())
 order by created_at limit 50 for update skip locked loop
 update shop_rules set budget=budget+o.subsidy;
 for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update shop_products set stock=stock+(item->>'qty')::int where tenant_id=o.tenant_id and id=(item->>'id')::uuid;
 end loop;
 update shop_orders set state='cancelled' where id=o.id;
 end loop;
end $$;
revoke all on function public.shop_expire() from public,anon,authenticated,service_role;
create or replace function public.shop_state(a uuid,staff boolean default false) returns jsonb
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
 'wallets',(select jsonb_agg(jsonb_build_object('store',i.tenant_id,'credit',i.credit,'balance',coalesce((select sum(c.amount) from shop_credit c where c.buyer=a and c.tenant_id=i.tenant_id),0))) from shop_issuers i join merchant_channels m on m.tenant_id=i.merchant where i.active and not m.use_main and m.allow_qris and m.web_qris),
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
create or replace function public.shop_run(a uuid,op text,p jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare me shop_accounts; s shop_stores; prod shop_products; rules shop_rules; o shop_orders; w shop_payouts;
 item jsonb; lines jsonb:='[]'; q int; grams_total int:=0; cost bigint:=0; freight bigint; subsidy_value bigint;
 target uuid:=(p->>'id')::uuid; result uuid; request_key uuid:=(p->>'key')::uuid;
 today date:=(now() at time zone 'Asia/Jakarta')::date; amt bigint;
 admin_op boolean:=op in('connect','block','approve','rider','rules','assign','payapprove','reject','sent');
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
 elsif op='connect' then
 if not coalesce((p->>'confirmed')::boolean,false) then raise insufficient_privilege;end if;
 select st.* into s from shop_stores st join tenants tn on tn.owner_user_id=st.owner_id join merchant_channels m on m.tenant_id=tn.id
 where tn.slug=p->>'merchant' and tn.status='active' and not m.use_main and m.allow_qris and m.web_qris and st.id=target and st.approved for update of st;
 if not found then raise exception 'ISSUER';end if;
 insert into shop_issuers(tenant_id,merchant,credit,destination)
 values(target,(select id from tenants where slug=p->>'merchant'),(p->>'credit')::boolean,p->>'destination')
 on conflict(tenant_id) do update set credit=excluded.credit,active=true,destination=excluded.destination
 where shop_issuers.merchant=excluded.merchant and not exists(select from shop_intents where tenant_id=target and status='reversed');
 if not found then raise exception 'ISSUER';end if;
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
 if not exists(select from shop_issuers si join merchant_channels mc on mc.tenant_id=si.merchant where si.tenant_id=s.id and si.active and not mc.use_main and mc.allow_qris and mc.web_qris and (p->>'method'='qris' or (p->>'method'='omzepay' and si.credit)) for share of si) then raise exception 'ISSUER';end if;
 if p->>'method'='qris' and not exists(select from channel_maintenance where not qris) then raise exception 'DISABLED';end if;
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
 if p->>'method'='qris' and cost+freight+50-subsidy_value not between 100 and 10000000 then raise exception 'QR_LIMIT';end if;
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
 if not exists(select from shop_issuers where tenant_id=s.id and active) then raise exception 'ISSUER';end if;
 amt:=(p->>'amount')::bigint;
 if amt<=0 or amt>(select coalesce(sum(amount),0) from shop_ledger where live and tenant_id=s.id) then raise exception 'BALANCE';end if;
 insert into shop_payouts(tenant_id,amount,request_id,destination,due) values(s.id,amt,request_key,(select destination from shop_issuers where tenant_id=s.id),shop_next_day(today)) returning id into result;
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
revoke all on function public.shop_state(uuid,boolean),public.shop_run(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.shop_state(uuid,boolean),public.shop_run(uuid,text,jsonb) to service_role;
alter function public.shop_run(uuid,text,jsonb) rename to shop_run_v1;
alter function public.shop_state(uuid,boolean) rename to shop_state_v1;
commit;
