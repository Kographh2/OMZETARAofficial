begin;
-- Isolated, simulation-only marketplace. No FK to POS orders, payments or withdrawals.
create table public.shop_accounts(
 id uuid primary key references auth.users, name text not null, email text unique not null,
 phone text not null default '', address text not null default '', city text not null default '', postcode text not null default '',
 blocked boolean not null default false, courier boolean not null default false, created_at timestamptz default now());
create table public.shop_stores(
 id uuid primary key default gen_random_uuid(), owner_id uuid unique not null references public.shop_accounts,
 name text not null, slug text unique not null check(slug ~ '^[a-z0-9][a-z0-9-]{2,48}$'),
 city text not null, description text not null default '', approved boolean not null default false);
create table public.shop_products(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.shop_stores,
 name text not null, description text not null, category text not null, image text not null,
 price integer not null check(price between 100 and 100000000), grams integer not null check(grams between 1 and 50000),
 stock integer not null check(stock between 0 and 100000), discount integer not null check(discount between 0 and 100),
 visible boolean not null default true, created_at timestamptz default now(), unique(tenant_id,id));
create table public.shop_rules(
 id boolean primary key default true check(id), promo int not null default 0 check(promo between 0 and 100),
 cap integer not null default 0 check(cap>=0), budget bigint not null default 0 check(budget>=0),
 jne integer not null default 12000 check(jne between 1 and 1000000), jnt integer not null default 11000 check(jnt between 1 and 1000000),
 local_rate integer not null default 8000 check(local_rate between 1 and 1000000));
insert into public.shop_rules default values;
create table public.shop_orders(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.shop_stores, buyer uuid not null references public.shop_accounts,
 request_id uuid not null, unique(buyer,request_id), items jsonb not null, recipient jsonb not null,
 goods bigint not null check(goods>=0), subsidy bigint not null check(subsidy between 0 and goods),
 fee integer not null default 50 check(fee=50), shipping bigint not null check(shipping>=0), grams int not null,
 total bigint generated always as (goods-subsidy+fee+shipping) stored,
 carrier text not null check(carrier in ('JNE','J&T','Lokal')), tracking text,
 state text not null default 'pending' check(state in ('pending','packing','transit','completed','cancelled')),
 courier uuid references public.shop_accounts, lat double precision check(lat between -90 and 90), lng double precision check(lng between -180 and 180),
 located timestamptz, created_at timestamptz not null default now(), paid_at timestamptz, completed_at timestamptz);
create index shop_delivery on public.shop_orders(courier,state);
create index shop_customer on public.shop_orders(buyer,created_at);
create index shop_sales on public.shop_orders(tenant_id,state);
create index shop_expiring on public.shop_orders(created_at) where state='pending';
create table public.shop_payouts(
 id uuid primary key default gen_random_uuid(), queue bigint generated always as identity unique,
 tenant_id uuid not null references public.shop_stores, request_id uuid unique not null, amount bigint not null check(amount>0),
 destination text not null, due date not null, state text not null default 'queued' check(state in('queued','approved','sent','rejected')),
 ref text unique, created_at timestamptz default now());
create table public.shop_ledger(
 id bigint generated always as identity primary key, tenant_id uuid not null references public.shop_stores,
 sale uuid unique references public.shop_orders, payout uuid references public.shop_payouts, kind text not null check(kind in('sale','hold','release')),
 amount bigint not null, created_at timestamptz default now(), unique(payout,kind),
 check((kind='sale' and sale is not null and payout is null and amount>=0) or
 (sale is null and payout is not null and ((kind='hold' and amount<0) or (kind='release' and amount>0)))));
create index shop_balance on public.shop_ledger(tenant_id);
do $$declare n text;begin
 foreach n in array array['shop_accounts','shop_stores','shop_products','shop_rules','shop_orders','shop_payouts','shop_ledger'] loop
 execute format('alter table public.%I enable row level security',n);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',n);
 end loop;
end $$;
insert into storage.buckets(id,name,public) values('shop-products','shop-products',true) on conflict(id) do nothing;
create function public.shop_next_day(d date) returns date immutable language sql as $$
 select d+case extract(isodow from d) when 5 then 3 when 6 then 2 else 1 end
$$;
create function public.shop_expire() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare o shop_orders; item jsonb;
begin
 for o in select * from shop_orders where state='pending' and created_at<=now()-interval '30 minutes'
 order by created_at limit 50 for update skip locked loop
 update shop_rules set budget=budget+o.subsidy;
 for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update shop_products set stock=stock+(item->>'qty')::int where tenant_id=o.tenant_id and id=(item->>'id')::uuid;
 end loop;
 update shop_orders set state='cancelled' where id=o.id;
 end loop;
end $$;
revoke all on function public.shop_expire() from public,anon,authenticated,service_role;
create function public.shop_state(a uuid,staff boolean default false) returns jsonb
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
 'rules',(select to_jsonb(r) from shop_rules r),
 'stores',(select jsonb_agg(case when staff then to_jsonb(s) else to_jsonb(s)-'owner_id' end order by s.name)
 from shop_stores s join shop_accounts x on x.id=s.owner_id where staff or s.id=own or (s.approved and not x.blocked)),
 'products',(select jsonb_agg(to_jsonb(p) order by p.created_at desc) from shop_products p join shop_stores s on s.id=p.tenant_id join shop_accounts x on x.id=s.owner_id
 where staff or s.id=own or (s.approved and not x.blocked and p.visible)),
 'accounts',case when staff then (select jsonb_agg(to_jsonb(x)-'address'-'phone'-'postcode' order by x.created_at desc) from shop_accounts x) end,
 'orders',(select jsonb_agg(case when staff then to_jsonb(o)-'recipient'-'lat'-'lng' else to_jsonb(o) end order by o.created_at desc) from shop_orders o
 where staff or o.buyer=a or o.tenant_id=own or (o.courier=a and me.courier and o.state='transit')),
 'ledger',(select jsonb_agg(to_jsonb(l) order by l.id desc) from shop_ledger l where l.tenant_id=own or staff),
 'payouts',(select jsonb_agg(to_jsonb(w) order by w.queue) from shop_payouts w where w.tenant_id=own or staff)
 ) into answer;
 return answer;
end $$;
create function public.shop_run(a uuid,op text,p jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare me shop_accounts; s shop_stores; prod shop_products; rules shop_rules; o shop_orders; w shop_payouts;
 item jsonb; lines jsonb:='[]'; q int; grams_total int:=0; cost bigint:=0; freight bigint; subsidy_value bigint;
 target uuid:=(p->>'id')::uuid; result uuid; request_key uuid:=(p->>'key')::uuid;
 today date:=(now() at time zone 'Asia/Jakarta')::date; amt bigint;
 admin_op boolean:=op in('block','approve','rider','rules','assign','payapprove','reject','sent');
begin
 if a is null then raise insufficient_privilege;end if;
 if admin_op then
 if not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 else
 if op='join' then
 insert into shop_accounts(id,name,email) select id,split_part(email,'@',1),email from auth.users where id=a on conflict(id) do nothing;
 end if;
 select * into me from shop_accounts where id=a for update;
 if me.id is null or me.blocked then raise insufficient_privilege;end if;
 select * into s from shop_stores where owner_id=a;
 end if;
 if op='join' then return a;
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
 select id into result from shop_orders where buyer=a and request_id=request_key;
 if found then return result;end if;
 if (select count(*) from shop_orders where buyer=a and state='pending')>=10 then raise exception 'PENDING';end if;
 if me.phone='' or me.address='' or me.city='' or me.postcode='' then raise exception 'ADDRESS';end if;
 if jsonb_array_length(p->'items') not between 1 and 50 then raise invalid_parameter_value;end if;
 select * into rules from shop_rules where id for update;
 select st.* into s from shop_stores st join shop_accounts x on x.id=st.owner_id where st.id=target and st.approved and not x.blocked and st.owner_id<>a for share of st;
 if not found then raise insufficient_privilege;end if;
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
 update shop_rules set budget=budget-subsidy_value;
 insert into shop_orders(tenant_id,request_id,buyer,recipient,items,goods,grams,shipping,carrier,subsidy)
 values(s.id,request_key,a,jsonb_build_object('name',me.name,'phone',me.phone,'address',me.address,'city',me.city,'postcode',me.postcode),lines,cost,grams_total,freight,p->>'carrier',subsidy_value) returning id into result;
 elsif op in ('simulate','cancel','ship','finish','assign','gps') then
 select * into o from shop_orders where id=target for update;
 if not found then raise insufficient_privilege;end if;
 if op='simulate' and o.state='pending' and o.created_at>now()-interval '30 minutes' and o.buyer=a and exists(select from shop_stores st join shop_accounts u on st.owner_id=u.id where st.id=o.tenant_id and st.approved and not u.blocked) then
 update shop_orders set state='packing',paid_at=now() where id=o.id;
 elsif op='cancel' and o.state in ('pending','packing') and (o.buyer=a or o.tenant_id=s.id) then
 update shop_rules set budget=budget+o.subsidy;
 for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
 update shop_products set stock=stock+(item->>'qty')::int where id=(item->>'id')::uuid and tenant_id=o.tenant_id;
 end loop;
 update shop_orders set state='cancelled' where id=o.id;
 elsif op='ship' and o.tenant_id=s.id and s.approved and o.state='packing' then
 if o.carrier<>'Lokal' and nullif(trim(p->>'tracking'),'') is null then raise invalid_parameter_value;end if;
 update shop_orders set tracking=p->>'tracking',state='transit' where id=o.id;
 elsif op='assign' and o.state='transit' and o.carrier='Lokal' and exists(select from shop_accounts where id=(p->>'courier')::uuid and courier and not blocked and id<>o.buyer) then
 update shop_orders set courier=(p->>'courier')::uuid,lat=null,lng=null,located=null where id=o.id;
 elsif op='gps' and o.state='transit' and o.courier=a and me.courier then
 update shop_orders set lat=(p->>'lat')::float8,lng=(p->>'lng')::float8,located=now() where id=o.id;
 elsif op='finish' and o.state='transit' and o.buyer=a and o.paid_at is not null then
 update shop_orders set state='completed',completed_at=now(),lat=null,lng=null,located=null where id=o.id;
 insert into shop_ledger(tenant_id,sale,kind,amount) values(o.tenant_id,o.id,'sale',o.goods);
 else raise insufficient_privilege;end if;

 elsif op='withdraw' then
 select * into s from shop_stores where owner_id=a and approved for update;
 if not found then raise insufficient_privilege;end if;
 select id into result from shop_payouts where request_id=request_key and tenant_id=s.id;
 if found then return result;end if;
 amt:=(p->>'amount')::bigint;
 if amt<=0 or amt>(select coalesce(sum(amount),0) from shop_ledger where tenant_id=s.id) then raise exception 'BALANCE';end if;
 insert into shop_payouts(tenant_id,amount,request_id,destination,due) values(s.id,amt,request_key,p->>'destination',shop_next_day(today)) returning id into result;
 insert into shop_ledger(tenant_id,payout,kind,amount) values(s.id,result,'hold',-amt);
 elsif op in ('payapprove','reject','sent') then
 perform pg_advisory_xact_lock(4400432);
 select * into w from shop_payouts where id=target and state in ('queued','approved') for update;
 if not found then raise insufficient_privilege;end if;
 if op='reject' then
 update shop_payouts set state='rejected' where id=w.id;
 insert into shop_ledger(tenant_id,payout,kind,amount) values(w.tenant_id,w.id,'release',w.amount);
 else
 if extract(isodow from today)>5 or today<w.due then raise exception 'WORKDAY';end if;
 if exists(select from shop_payouts where state in ('queued','approved') and queue<w.queue) then raise exception 'FIFO';end if;
 if not exists(select from shop_stores st join shop_accounts u on u.id=st.owner_id where st.id=w.tenant_id and not u.blocked and st.approved) then raise insufficient_privilege;end if;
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
 values(a,'shop.'||op,'omzeshop',coalesce(result,target,a)::text,jsonb_build_object('sandbox',true));
 end if;
 return coalesce(result,target,a);
end $$;
revoke all on function public.shop_state(uuid,boolean),public.shop_run(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.shop_state(uuid,boolean),public.shop_run(uuid,text,jsonb) to service_role;
commit;
