begin;
alter table public.platform_settings add column growth_months integer not null default 3 check(growth_months between 0 and 12);
update public.platform_settings set trial_days=growth_months*30 where id=1;
create table public.billing_orders(
 id uuid primary key,tenant_id uuid not null references public.tenants,actor uuid references public.profiles,
 plan_id uuid references public.plans,order_id uuid references public.orders,
 channel text not null check(channel in ('QRIS','PERMATA','BRI','MANDIRI','BNI','BNC','ALFAMART','INDOMARET','FREE')),
 amount bigint not null check(amount>=0),months int not null default 1,bonus int not null default 0,
 state text not null default 'creating' check(state in ('creating','pending','paid','failed','expired')),
 partner text,contract text,code text,expected bigint,fee bigint,live boolean not null default false,
 expires timestamptz,created_at timestamptz not null default now(),paid_at timestamptz,
 check((plan_id is null)<>(order_id is null)),check(order_id is null or channel in ('PERMATA','BRI','MANDIRI','BNI','BNC')));
create unique index billing_active_plan on public.billing_orders(tenant_id) where plan_id is not null and state in ('creating','pending');
create unique index billing_active_order on public.billing_orders(order_id) where state in ('creating','pending');
create unique index billing_contract on public.billing_orders(partner,contract) where contract is not null;
create table public.billing_events(partner text,event text,invoice uuid references public.billing_orders,primary key(partner,event));
create table public.growth_claims(actor uuid primary key,tenant_id uuid unique not null references public.tenants);
insert into public.growth_claims select distinct on(t.owner_user_id) t.owner_user_id,t.id from public.tenants t join public.licenses l on l.tenant_id=t.id where t.owner_user_id is not null;
create or replace function public.create_tenant_with_trial(
  p_name text,
  p_slug text,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_tenant uuid;
  v_plan uuid;
  v_trial_days integer := 90;
  v_slug text := lower(trim(p_slug));
  v_name text := trim(p_name);
begin
  if v_user is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if v_name is null or length(v_name) < 2 then
    raise exception 'INVALID_NAME';
  end if;
  if v_slug !~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$' or length(v_slug) < 3 then
    raise exception 'INVALID_SLUG';
  end if;
  if exists (select 1 from public.tenant_memberships where user_id = v_user and is_active = true) then
    raise exception 'ALREADY_HAS_TENANT';
  end if;
  if exists (select 1 from public.tenants where slug = v_slug) then
    raise exception 'SLUG_TAKEN';
  end if;

  insert into public.tenants (owner_user_id, name, slug, description, status)
  values (v_user, v_name, v_slug, nullif(trim(coalesce(p_description, '')), ''), 'active')
  returning id into v_tenant;

  insert into public.tenant_memberships (tenant_id, user_id, role, is_active)
  values (v_tenant, v_user, 'tenant_admin', true);

  insert into public.tenant_settings (tenant_id) values (v_tenant)
  on conflict (tenant_id) do nothing;

  insert into public.store_customizations (tenant_id) values (v_tenant)
  on conflict (tenant_id) do nothing;

  insert into public.branches (tenant_id, name, code, is_active)
  values (v_tenant, 'Toko Utama', 'PUSAT', true);

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted)
  values (v_user, v_tenant, 'tenant.created', 'tenant', v_tenant::text, jsonb_build_object('checkout_required', true));

  return v_tenant;
end;
$$;

create function public.billing_finish(i uuid,partner_in text,event_in text,received bigint,contract_in text,code_in text,channel_in text)
returns void language plpgsql security definer set search_path='' as $$
declare x public.billing_orders; dt timestamptz; lid uuid; b int; pid uuid;
begin
 select * into strict x from public.billing_orders where id=i for update;
 if x.channel<>'FREE' then
 if not x.live or x.state not in ('pending','paid') or x.partner is distinct from partner_in or x.expected is distinct from received or event_in is null
 or x.channel<>channel_in or (x.channel<>'QRIS' and (x.contract is distinct from contract_in or x.code is distinct from code_in))
 then raise exception 'PAYMENT_MISMATCH'; end if;
 end if;
 if x.state='paid' then return; end if;
 if x.channel<>'FREE' and (x.expected is null or received<=0 or x.partner is null or x.code is null) then raise exception 'INVALID_TICKET';end if;
 insert into public.billing_events values(partner_in,event_in,i);
 update public.billing_orders set state='paid',paid_at=now() where id=i;
 if x.order_id is not null then
 select id into strict pid from public.payments where tenant_id=x.tenant_id and order_id=x.order_id and provider_reference='OMV'||i::text and status='awaiting_customer';
 if public.settle_order_payment(x.tenant_id,x.order_id,pid,'binderpay','OMV'||i::text,'va','va:'||i,null,jsonb_build_object('paid_amount_idr',received)) is distinct from pid then raise exception 'CONFLICT';end if;
 return;
 end if;
 perform 1 from public.tenants where id=x.tenant_id for update;
 if x.channel='FREE' then
 insert into public.growth_claims values(x.actor,x.tenant_id);
 if exists(select from public.licenses where tenant_id=x.tenant_id) then raise exception 'INELIGIBLE';end if;
 end if;
 select greatest(now(),max(expires_at)) into dt from public.licenses where tenant_id=x.tenant_id and status in ('active','trial');
 b:=case when exists(select from public.licenses where tenant_id=x.tenant_id and bonus_days>0) then 0 else x.bonus end;
 insert into public.licenses(tenant_id,plan_id,status,source,trial_started_at,paid_period_start,paid_period_end,expires_at,bonus_days,period_months,amount_idr,payment_reference)
 values(x.tenant_id,x.plan_id,case when x.amount=0 then 'trial'::public.license_status else 'active'::public.license_status end,
 case when x.amount=0 then 'trial' else 'online' end,case when x.amount=0 then now() end,dt,dt+make_interval(months=>x.months),dt+make_interval(months=>x.months,days=>b),b,x.months,x.amount,i::text) returning id into lid;
 update public.tenants set status='active' where id=x.tenant_id and status in ('past_due','grace_period','read_only');
 if x.amount>0 then
 insert into public.platform_finance_entries(entry_type,category,amount_idr,description,reference_type,reference_id,idempotency_key)
 values('income','license',x.amount,'Lisensi online '||i,'license',lid,'license:'||lid);
 if x.channel='QRIS' and x.fee>0 then
 insert into public.platform_finance_entries(entry_type,category,amount_idr,description,reference_type,reference_id,idempotency_key)
 values('expense','gateway_fee',x.fee,'Biaya QRIS lisensi','license',lid,'fee:'||lid);
 end if;end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted) values(x.actor,x.tenant_id,'license.checkout','license',lid::text,jsonb_build_object('invoice',i));
end $$;

create function public.billing_start(i uuid,t uuid,a uuid,plan uuid,ord uuid,ch text,quote bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x public.billing_orders; p public.plans; s public.platform_settings; n bigint; m int:=1; b int:=0;
begin
 if plan is not null then
 perform 1 from public.tenants where id=t and status in ('active','past_due','read_only','grace_period') and owner_user_id=a for update;
 if not found or not exists(select from public.tenant_memberships where tenant_id=t and user_id=a and is_active and role='tenant_admin') then raise insufficient_privilege;end if;
 select * into strict p from public.plans where id=plan and is_active and is_public and price_idr>0;
 select * into strict s from public.platform_settings where id=1;
 n:=p.price_idr;
 if ch='FREE' then
 if p.code<>'growth' or s.growth_months=0 then raise exception 'NO_PROMO';end if;
 n:=0;m:=s.growth_months;
 elsif s.bonus_enabled then b:=s.bonus_days;end if;
 else
 select total_idr into strict n from public.orders where tenant_id=t and id=ord and paid_at is null and status not in ('cancelled','completed') for update;
 end if;
 select * into x from public.billing_orders where tenant_id=t and (order_id=ord or (plan_id is not null and plan is not null)) and state in ('creating','pending');
 if found then
 if x.expires>now() or (x.expires is null and x.created_at>now()-interval '5 minutes') then return to_jsonb(x);end if;
 update public.billing_orders set state='expired' where id=x.id;
 update public.payments set status='expired' where tenant_id=t and order_id=ord and provider_reference='OMV'||x.id and status in ('created','awaiting_customer');
 end if;
 if n is distinct from quote or (ord is not null and exists(select from public.payments where tenant_id=t and order_id=ord and status not in ('expired','cancelled','failed'))) then raise exception 'CONFLICT';end if;
 insert into public.billing_orders(id,tenant_id,actor,plan_id,order_id,channel,amount,months,bonus) values(i,t,a,plan,ord,ch,n,m,b) returning * into x;
 if ord is not null then
 insert into public.payments(tenant_id,order_id,provider,provider_reference,idempotency_key,amount_idr,status,payment_method,metadata)
 values(t,ord,'binderpay','OMV'||i,'va:'||i,n,'created','va','{}');
 end if;
 if ch='FREE' then perform public.billing_finish(i,'promo',i::text,0,null,null,ch); x.state:='paid';end if;
 return to_jsonb(x);
end $$;
create function public.billing_ready(i uuid,details jsonb) returns void language plpgsql security definer set search_path='' as $$
declare x public.billing_orders;
begin
 update public.billing_orders set expected=(details->>'expected')::bigint,fee=(details->>'fee')::bigint,
 code=details->>'code',contract=details->>'contract',partner=details->>'partner',live=(details->>'live')::boolean,
 expires=(details->>'expires')::timestamptz,state='pending' where id=i and state='creating' returning * into strict x;
 if x.expected is null or x.expected<x.amount or x.expected>x.amount+coalesce(x.fee,0)
 or x.code is null or x.partner is null or x.expires is null or x.expires<=now() or (x.channel<>'QRIS' and x.contract is null)
 then raise exception 'INVALID_TICKET';end if;
 if x.order_id is not null then
 update public.payments set status='awaiting_customer',metadata=jsonb_build_object('va',details-'partner'-'contract','channel',x.channel)
 where tenant_id=x.tenant_id and order_id=x.order_id and provider_reference='OMV'||i and status='created';
 if not found then raise exception 'CONFLICT';end if;end if;
end $$;
create table public.platform_cashouts(id uuid primary key default gen_random_uuid(),amount bigint not null check(amount>0),destination text not null,
 state text not null default 'reserved',proof text unique,created_at timestamptz default now());
create table public.platform_cleared(entry_id uuid primary key references public.platform_finance_entries,net bigint not null check(net>0),proof text unique not null,created_at timestamptz default now());
create function public.platform_cashflow(a uuid,op text,i uuid,n bigint,ref text) returns void language plpgsql security definer set search_path='' as $$
declare available bigint;
begin
 if not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(239343);
 if op='promo' then update public.platform_settings set growth_months=n,trial_days=n*30 where id=1;
 elsif op='clear' then
 insert into public.platform_cleared(entry_id,net,proof) select id,n,ref from public.platform_finance_entries f where id=i and entry_type='income' and category in ('license','order_fee') and n<=amount_idr-coalesce((select sum(amount_idr) from public.platform_finance_entries where reference_id=f.reference_id and category='gateway_fee'),0);
 if not found then raise exception 'NOT_CLEARABLE';end if;
 elsif op='reserve' then
 select coalesce((select sum(net) from public.platform_cleared),0)-coalesce((select sum(amount) from public.platform_cashouts where state<>'cancelled'),0) into available;
 if n>available then raise exception 'INSUFFICIENT';end if;
 insert into public.platform_cashouts(id,amount,destination) values(i,n,ref);
 elsif op in ('sent','cancelled') then
 update public.platform_cashouts set state=op,proof=case when op='sent' then ref end where id=i and state='reserved';
 if not found then raise exception 'CONFLICT';end if;
 else raise exception 'UNKNOWN';end if;
 insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted) values(a,'platform.'||op,'platform_cashflow',i::text,jsonb_build_object('amount',n));
end $$;
alter table public.billing_orders enable row level security;
revoke all on public.billing_orders from public,anon,authenticated;
grant select on public.billing_orders to service_role;
alter table public.billing_events enable row level security;
revoke all on public.billing_events from public,anon,authenticated;
grant select on public.billing_events to service_role;
alter table public.growth_claims enable row level security;
revoke all on public.growth_claims from public,anon,authenticated;
grant select on public.growth_claims to service_role;
alter table public.platform_cashouts enable row level security;
revoke all on public.platform_cashouts from public,anon,authenticated;
grant select on public.platform_cashouts to service_role;
alter table public.platform_cleared enable row level security;
revoke all on public.platform_cleared from public,anon,authenticated;
grant select on public.platform_cleared to service_role;
revoke all on function public.billing_finish(uuid,text,text,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.billing_finish(uuid,text,text,bigint,text,text,text) to service_role;
revoke all on function public.billing_start(uuid,uuid,uuid,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.billing_start(uuid,uuid,uuid,uuid,uuid,text,bigint) to service_role;
revoke all on function public.billing_ready(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.billing_ready(uuid,jsonb) to service_role;
revoke all on function public.platform_cashflow(uuid,text,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.platform_cashflow(uuid,text,uuid,bigint,text) to service_role;
create function public.platform_balance(a uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 return jsonb_build_object('licenses',coalesce((select sum(amount_idr) from public.platform_finance_entries where entry_type='income' and category='license'),0),
 'fees',coalesce((select sum(amount_idr) from public.platform_finance_entries where entry_type='income' and category='order_fee'),0),
 'cleared',coalesce((select sum(net) from public.platform_cleared),0),
 'reserved',coalesce((select sum(amount) from public.platform_cashouts where state='reserved'),0),
 'sent',coalesce((select sum(amount) from public.platform_cashouts where state='sent'),0));
end $$;
revoke all on function public.platform_balance(uuid) from public,anon,authenticated;
grant execute on function public.platform_balance(uuid) to service_role;
-- All payment methods share an order lock while a VA is outstanding.
create function public.guard_va_payment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status not in ('created','awaiting_customer','processing','paid') then return new; end if;
 perform 1 from public.orders where tenant_id=new.tenant_id and id=new.order_id for update;
 if new.payment_method='va' then
 if not exists(select from public.billing_orders x where x.order_id=new.order_id and x.tenant_id=new.tenant_id
 and 'OMV'||x.id=new.provider_reference and x.amount=new.amount_idr and
 ((new.status='paid' and x.state='paid') or (new.status<>'paid' and x.state in ('creating','pending')))) then raise exception 'VA_NOT_VERIFIED';end if;
 elsif exists(select from public.billing_orders x where x.order_id=new.order_id and x.tenant_id=new.tenant_id and x.state in ('creating','pending')
 and coalesce(x.expires,x.created_at+interval '5 minutes')>now()) then raise exception 'VA_ACTIVE';end if;
 return new;
end $$;
create trigger prevent_duplicate_va before insert or update of status,payment_method on public.payments for each row execute function public.guard_va_payment();
-- VA proceeds settle directly to the store. Exclude these sales and related fees from its withdrawal balance.
create or replace function public.tenant_ledger_balance(p_tenant_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(
    case
      when e.entry_type = 'income' then e.amount_idr
      when e.entry_type = 'expense' then -e.amount_idr
      when e.entry_type = 'reversal' then
        case when coalesce(o.entry_type, 'expense') = 'income'
          then -e.amount_idr
          else e.amount_idr
        end
      else 0
    end
  ), 0)::bigint
  from public.tenant_finance_entries e
  left join public.tenant_finance_entries o
    on o.id = e.reference_id and o.tenant_id = e.tenant_id
  where e.tenant_id = p_tenant_id and not exists(
 select from public.billing_orders x where x.tenant_id=e.tenant_id and x.state='paid'
 and x.order_id=case when e.reference_type='order' then e.reference_id
 when e.entry_type='reversal' and o.reference_type='order' then o.reference_id end
);
$$;
revoke all on function public.tenant_ledger_balance(uuid) from public,anon,authenticated;
grant execute on function public.tenant_ledger_balance(uuid) to service_role;
commit;
