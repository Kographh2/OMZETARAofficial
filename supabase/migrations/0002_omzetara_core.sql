-- OMZETARA core hardening migration (additive).
-- Preserves 0001_initial_schema.sql. Review in staging before production.
-- Security model: RLS for tenant isolation; financial writes go through
-- security-definer RPCs called only by the server service role.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Profiles and auth synchronization
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists locale text not null default 'id';

update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and p.email is null;

create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email))
  where email is not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, phone)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(coalesce(new.email, 'pengguna'), '@', 1)),
    nullif(new.raw_user_meta_data->>'phone', '')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.sync_user_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
after update of email on auth.users
for each row execute function public.sync_user_email();

-- ---------------------------------------------------------------------------
-- 2. Schema extensions
-- ---------------------------------------------------------------------------
alter table public.tenants add column if not exists updated_at timestamptz not null default now();

alter table public.branches add column if not exists code text;
alter table public.branches add column if not exists phone text;

alter table public.categories add column if not exists updated_at timestamptz not null default now();

alter table public.products add column if not exists sku text;
alter table public.products add column if not exists cost_idr bigint not null default 0;
alter table public.products add column if not exists is_featured boolean not null default false;
alter table public.products add column if not exists track_stock boolean not null default false;
alter table public.products add column if not exists low_stock_threshold integer not null default 5;

update public.products set low_stock_threshold = 5 where low_stock_threshold is null;
alter table public.products alter column low_stock_threshold set not null;

create index if not exists idx_products_tenant_sku on public.products (tenant_id, sku);

alter table public.orders add column if not exists public_token uuid;
update public.orders set public_token = gen_random_uuid() where public_token is null;
alter table public.orders alter column public_token set default gen_random_uuid();
alter table public.orders alter column public_token set not null;
create unique index if not exists orders_public_token_uidx on public.orders (public_token);

alter table public.orders add column if not exists idempotency_key text;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.orders add column if not exists cancelled_reason text;
create unique index if not exists orders_tenant_idempotency_uidx
  on public.orders (tenant_id, idempotency_key)
  where idempotency_key is not null;

alter table public.order_items add column if not exists options_snapshot jsonb not null default '[]'::jsonb;
alter table public.order_items add column if not exists discount_idr bigint not null default 0;

alter table public.payments add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table public.payments add column if not exists paid_at timestamptz;
alter table public.payments add column if not exists currency char(3) not null default 'IDR';
create unique index if not exists payments_provider_reference_uidx
  on public.payments (provider, provider_reference)
  where provider_reference is not null;

alter table public.licenses add column if not exists source text not null default 'trial';
alter table public.licenses add column if not exists amount_idr bigint not null default 0;
alter table public.licenses add column if not exists payment_reference text;
alter table public.licenses add column if not exists promotion_code text;
alter table public.licenses add column if not exists period_months integer not null default 0;

alter table public.plans add column if not exists description text;
alter table public.plans add column if not exists trial_days integer not null default 90;
alter table public.plans add column if not exists is_public boolean not null default true;
alter table public.plans add column if not exists sort_order integer not null default 0;

alter table public.store_customizations add column if not exists custom_font_license_confirmed boolean not null default false;

alter table public.tenant_finance_entries add column if not exists idempotency_key text;
alter table public.tenant_finance_entries add column if not exists entry_date date not null default (now() at time zone 'Asia/Jakarta')::date;
create unique index if not exists tenant_finance_idempotency_uidx
  on public.tenant_finance_entries (tenant_id, idempotency_key);

alter table public.platform_finance_entries add column if not exists entry_date date not null default (now() at time zone 'Asia/Jakarta')::date;
alter table public.platform_finance_entries add column if not exists idempotency_key text;
create unique index if not exists platform_finance_idempotency_uidx
  on public.platform_finance_entries (idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------
-- 3. New tables
-- ---------------------------------------------------------------------------
create table if not exists public.tenant_settings (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  receipt_footer text default 'Terima kasih telah berbelanja.',
  tax_percent numeric(5,2) not null default 0 check (tax_percent >= 0 and tax_percent <= 100),
  service_charge_percent numeric(5,2) not null default 0 check (service_charge_percent >= 0 and service_charge_percent <= 100),
  tax_inclusive boolean not null default false,
  min_order_idr bigint not null default 0 check (min_order_idr >= 0),
  accept_orders boolean not null default true,
  open_days integer[] not null default '{1,2,3,4,5,6,7}'::integer[],
  open_time time not null default '08:00',
  close_time time not null default '22:00',
  allow_dine_in boolean not null default true,
  allow_takeaway boolean not null default true,
  allow_pickup boolean not null default true,
  customer_name_required boolean not null default true,
  customer_phone_required boolean not null default false,
  customer_notes_enabled boolean not null default true,
  cashier_can_discount boolean not null default false,
  bank_name text,
  bank_account_number text,
  bank_account_name text,
  updated_at timestamptz not null default now()
);

insert into public.tenant_settings (tenant_id)
select id from public.tenants
on conflict (tenant_id) do nothing;

create table if not exists public.product_options (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  is_required boolean not null default false,
  max_select integer not null default 1 check (max_select between 1 and 10),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_product_options_product on public.product_options (product_id);

create table if not exists public.product_option_values (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  option_id uuid not null references public.product_options(id) on delete cascade,
  name text not null,
  price_delta_idr bigint not null default 0,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_option_values_option on public.product_option_values (option_id);

create table if not exists public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  actor_user_id uuid references public.profiles(id),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_order_events_order on public.order_status_events (order_id, created_at);

create table if not exists public.daily_order_counters (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  counter_date date not null,
  last_number integer not null default 0,
  primary key (tenant_id, counter_date)
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  bonus_days integer not null check (bonus_days >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  max_redemptions integer,
  redemption_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.license_promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  license_id uuid not null references public.licenses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (promotion_id, tenant_id)
);

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  trial_days integer not null default 90 check (trial_days >= 0),
  grace_days integer not null default 7 check (grace_days >= 0),
  bonus_days integer not null default 60 check (bonus_days >= 0),
  bonus_enabled boolean not null default true,
  sales_whatsapp text,
  support_email text,
  maintenance_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.scanner_device_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  device_id uuid not null references public.scanner_devices(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists idx_scanner_sessions_device on public.scanner_device_sessions (device_id);

create table if not exists public.scanner_scan_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  device_id uuid not null references public.scanner_devices(id) on delete cascade,
  payload text not null,
  status text not null default 'pending' check (status in ('pending', 'consumed', 'rejected')),
  received_at timestamptz not null default now(),
  consumed_at timestamptz,
  consumed_by uuid references public.profiles(id)
);
create index if not exists idx_scan_events_tenant_time on public.scanner_scan_events (tenant_id, received_at desc);

alter table public.scanner_pairing_tokens add column if not exists branch_id uuid references public.branches(id) on delete set null;
alter table public.scanner_pairing_tokens add column if not exists attempts integer not null default 0;

create index if not exists idx_licenses_tenant_created on public.licenses (tenant_id, created_at desc);
create index if not exists idx_audit_created on public.audit_logs (created_at desc);
create index if not exists idx_orders_public_token on public.orders (public_token);

-- ---------------------------------------------------------------------------
-- 4. Security helper functions
-- ---------------------------------------------------------------------------
create or replace function public.is_tenant_admin(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = target_tenant
      and tm.user_id = auth.uid()
      and tm.is_active = true
      and tm.role = 'tenant_admin'
  );
$$;

create or replace function public.current_tenant_role(target_tenant uuid)
returns public.tenant_role
language sql
stable
security definer
set search_path = public
as $$
  select tm.role
  from public.tenant_memberships tm
  where tm.tenant_id = target_tenant
    and tm.user_id = auth.uid()
    and tm.is_active = true
  limit 1;
$$;

-- No direct write policies on financial tables: use service-role RPCs.

-- ---------------------------------------------------------------------------
-- 5. Secure RPCs
-- ---------------------------------------------------------------------------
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

  select coalesce((select trial_days from public.platform_settings where id = 1), 90)
  into v_trial_days;
  v_trial_days := greatest(0, coalesce(v_trial_days, 90));

  select id into v_plan
  from public.plans
  where is_active = true
  order by sort_order asc, price_idr asc
  limit 1;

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

  insert into public.licenses (
    tenant_id, plan_id, status, source, trial_started_at, expires_at, bonus_days
  ) values (
    v_tenant,
    v_plan,
    'trial',
    'trial',
    now(),
    now() + make_interval(days => v_trial_days),
    0
  );

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted)
  values (v_user, v_tenant, 'tenant.created', 'tenant', v_tenant::text, jsonb_build_object('trial_days', v_trial_days));

  return v_tenant;
end;
$$;

create or replace function public.allocate_order_number(
  p_tenant_id uuid,
  p_prefix text default 'ORD'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := (now() at time zone 'Asia/Jakarta')::date;
  v_seq integer;
  v_prefix text := upper(coalesce(nullif(trim(p_prefix), ''), 'ORD'));
begin
  insert into public.daily_order_counters (tenant_id, counter_date, last_number)
  values (p_tenant_id, v_date, 1)
  on conflict (tenant_id, counter_date)
  do update set last_number = public.daily_order_counters.last_number + 1
  returning last_number into v_seq;

  return v_prefix || '-' || to_char(v_date, 'YYMMDD') || '-' || lpad(v_seq::text, 3, '0');
end;
$$;

create or replace function public.storage_tenant_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = public, storage
as $$
declare
  parts text[] := storage.foldername(object_name);
  v_raw text;
begin
  if parts is null or array_length(parts, 1) < 2 or parts[1] <> 'tenants' then
    return null;
  end if;
  v_raw := parts[2];
  begin
    return v_raw::uuid;
  exception when others then
    return null;
  end;
end;
$$;

create or replace function public.settle_order_payment(
  p_tenant_id uuid,
  p_order_id uuid,
  p_payment_id uuid,
  p_provider text,
  p_provider_reference text,
  p_payment_method text,
  p_idempotency_key text,
  p_actor_user_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_paid_id uuid;
  v_key text := coalesce(nullif(trim(p_idempotency_key), ''), 'pay-' || gen_random_uuid()::text);
begin
  select * into v_order
  from public.orders
  where id = p_order_id and tenant_id = p_tenant_id
  for update;

  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status = 'cancelled' then raise exception 'ORDER_CANCELLED'; end if;

  select id into v_paid_id
  from public.payments
  where tenant_id = p_tenant_id and order_id = p_order_id and status = 'paid'
  limit 1;

  if v_paid_id is not null then
    return v_paid_id;
  end if;

  if p_payment_id is not null then
    select * into v_payment
    from public.payments
    where id = p_payment_id and tenant_id = p_tenant_id and order_id = p_order_id
    for update;
    if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
    if v_payment.amount_idr <> v_order.total_idr then raise exception 'AMOUNT_MISMATCH'; end if;

    update public.payments
    set status = 'paid',
        paid_at = now(),
        provider = coalesce(nullif(p_provider, ''), provider),
        provider_reference = coalesce(nullif(p_provider_reference, ''), provider_reference),
        payment_method = coalesce(nullif(p_payment_method, ''), payment_method),
        metadata = coalesce(metadata, '{}'::jsonb) || coalesce(p_metadata, '{}'::jsonb),
        updated_at = now()
    where id = p_payment_id
    returning * into v_payment;

    v_paid_id := v_payment.id;
  else
    insert into public.payments (
      tenant_id, order_id, provider, provider_reference, idempotency_key,
      amount_idr, status, payment_method, paid_at, metadata
    ) values (
      p_tenant_id, p_order_id, coalesce(nullif(p_provider, ''), 'manual'),
      p_provider_reference, v_key,
      v_order.total_idr, 'paid', p_payment_method, now(), coalesce(p_metadata, '{}'::jsonb)
    )
    on conflict (tenant_id, idempotency_key) do nothing
    returning * into v_payment;

    if v_payment.id is null then
      select * into v_payment
      from public.payments
      where tenant_id = p_tenant_id and idempotency_key = v_key
      limit 1;
    end if;

    if v_payment.id is null then raise exception 'PAYMENT_WRITE_FAILED'; end if;
    if v_payment.order_id <> p_order_id then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    v_paid_id := v_payment.id;
  end if;

  update public.orders
  set paid_at = coalesce(paid_at, now())
  where id = p_order_id;

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    reference_type, reference_id, idempotency_key, created_by
  ) values (
    p_tenant_id, 'income', 'sales', v_order.total_idr,
    'Pembayaran pesanan ' || v_order.order_number,
    'order', p_order_id, 'order-paid:' || p_order_id::text, p_actor_user_id
  )
  on conflict (tenant_id, idempotency_key) do nothing;

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted
  ) values (
    p_actor_user_id, p_tenant_id, 'payment.settled', 'payment', v_paid_id::text,
    jsonb_build_object('order_id', p_order_id, 'provider', p_provider, 'method', p_payment_method)
  );

  return v_paid_id;
end;
$$;

create or replace function public.activate_license(
  p_tenant_id uuid,
  p_plan_id uuid,
  p_actor_user_id uuid,
  p_start_date date,
  p_months integer,
  p_amount_idr bigint,
  p_bonus_days integer default 0,
  p_promotion_id uuid default null,
  p_payment_reference text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_license uuid;
  v_plan public.plans%rowtype;
  v_paid_end timestamptz;
  v_expires timestamptz;
  v_bonus integer := greatest(0, coalesce(p_bonus_days, 0));
  v_months integer := greatest(1, coalesce(p_months, 1));
begin
  select * into v_plan from public.plans where id = p_plan_id and is_active = true;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;

  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'TENANT_NOT_FOUND';
  end if;

  v_paid_end := (p_start_date::timestamp at time zone 'Asia/Jakarta') + make_interval(months => v_months);
  v_expires := v_paid_end + make_interval(days => v_bonus);

  if p_promotion_id is not null then
    if exists (
      select 1 from public.license_promotion_redemptions
      where promotion_id = p_promotion_id and tenant_id = p_tenant_id
    ) then
      raise exception 'PROMOTION_ALREADY_REDEEMED';
    end if;
  end if;

  insert into public.licenses (
    tenant_id, plan_id, status, source, trial_started_at,
    paid_period_start, paid_period_end, bonus_days, expires_at,
    activated_by, activation_note, amount_idr, payment_reference,
    promotion_code, period_months
  ) values (
    p_tenant_id, p_plan_id, 'active', 'manual_payment',
    (select min(created_at) from public.licenses where tenant_id = p_tenant_id and source = 'trial'),
    p_start_date::timestamp at time zone 'Asia/Jakarta',
    v_paid_end, v_bonus, v_expires,
    p_actor_user_id, nullif(trim(coalesce(p_note, '')), ''),
    greatest(0, coalesce(p_amount_idr, 0)), nullif(trim(coalesce(p_payment_reference, '')), ''),
    (select code from public.promotions where id = p_promotion_id),
    v_months
  ) returning id into v_license;

  update public.tenants
  set status = 'active', updated_at = now()
  where id = p_tenant_id;

  if p_promotion_id is not null then
    insert into public.license_promotion_redemptions (promotion_id, tenant_id, license_id)
    values (p_promotion_id, p_tenant_id, v_license);

    update public.promotions
    set redemption_count = redemption_count + 1
    where id = p_promotion_id;
  end if;

  if coalesce(p_amount_idr, 0) > 0 then
    insert into public.platform_finance_entries (
      entry_type, category, amount_idr, description, reference_type, reference_id,
      idempotency_key, created_by
    ) values (
      'income', 'license', p_amount_idr,
      'Aktivasi lisensi ' || v_plan.name || ' — ' || p_months || ' bulan',
      'license', v_license, 'license:' || v_license::text, p_actor_user_id
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, reason, metadata_redacted
  ) values (
    p_actor_user_id, p_tenant_id, 'license.activated', 'license', v_license::text,
    nullif(trim(coalesce(p_note, '')), ''),
    jsonb_build_object(
      'plan_code', v_plan.code,
      'months', v_months,
      'bonus_days', v_bonus,
      'amount_idr', p_amount_idr,
      'promotion_id', p_promotion_id
    )
  );

  return v_license;
end;
$$;

revoke all on function public.allocate_order_number(uuid, text) from public, anon, authenticated;
revoke all on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.activate_license(uuid, uuid, uuid, date, integer, bigint, integer, uuid, text, text) from public, anon, authenticated;
grant execute on function public.allocate_order_number(uuid, text) to service_role;
grant execute on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) to service_role;
grant execute on function public.activate_license(uuid, uuid, uuid, date, integer, bigint, integer, uuid, text, text) to service_role;
revoke all on function public.create_tenant_with_trial(text, text, text) from public, anon;
grant execute on function public.create_tenant_with_trial(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.tenant_settings enable row level security;
alter table public.product_options enable row level security;
alter table public.product_option_values enable row level security;
alter table public.order_status_events enable row level security;
alter table public.daily_order_counters enable row level security;
alter table public.promotions enable row level security;
alter table public.license_promotion_redemptions enable row level security;
alter table public.platform_settings enable row level security;
alter table public.scanner_device_sessions enable row level security;
alter table public.scanner_scan_events enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select
using (
  id = auth.uid()
  or public.is_platform_super_admin()
  or exists (
    select 1 from public.tenant_memberships tm
    where tm.user_id = profiles.id and public.is_tenant_admin(tm.tenant_id)
  )
);

drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update
using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists "platform admin read self" on public.platform_admins;
create policy "platform admin read self" on public.platform_admins for select
using (user_id = auth.uid() or public.is_platform_super_admin());

drop policy if exists "tenant admins update own tenant" on public.tenants;
create policy "tenant admins update own tenant" on public.tenants for update
using (public.is_tenant_admin(id))
with check (public.is_tenant_admin(id));

drop policy if exists "super admin update tenants" on public.tenants;
create policy "super admin update tenants" on public.tenants for update
using (public.is_platform_super_admin())
with check (public.is_platform_super_admin());

drop policy if exists "memberships tenant admin read" on public.tenant_memberships;
create policy "memberships tenant admin read" on public.tenant_memberships for select
using (public.is_tenant_admin(tenant_id) or public.is_platform_super_admin());

drop policy if exists "memberships tenant admin write" on public.tenant_memberships;
create policy "memberships tenant admin write" on public.tenant_memberships for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "memberships tenant admin update" on public.tenant_memberships;
create policy "memberships tenant admin update" on public.tenant_memberships for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "memberships tenant admin delete" on public.tenant_memberships;
create policy "memberships tenant admin delete" on public.tenant_memberships for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists "plans public read" on public.plans;
create policy "plans public read" on public.plans for select
using (is_active = true and is_public = true);

drop policy if exists "plans super admin read" on public.plans;
create policy "plans super admin read" on public.plans for select
using (public.is_platform_super_admin());

drop policy if exists "licenses member read" on public.licenses;
create policy "licenses member read" on public.licenses for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "tenant settings member read" on public.tenant_settings;
create policy "tenant settings member read" on public.tenant_settings for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "tenant settings admin write" on public.tenant_settings;
create policy "tenant settings admin write" on public.tenant_settings for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "tenant settings admin update" on public.tenant_settings;
create policy "tenant settings admin update" on public.tenant_settings for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "branches admin write" on public.branches;
create policy "branches admin write" on public.branches for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "branches admin update" on public.branches;
create policy "branches admin update" on public.branches for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "categories admin write" on public.categories;
create policy "categories admin write" on public.categories for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "categories admin update" on public.categories;
create policy "categories admin update" on public.categories for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "categories admin delete" on public.categories;
create policy "categories admin delete" on public.categories for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists "products admin write" on public.products;
create policy "products admin write" on public.products for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "products admin update" on public.products;
create policy "products admin update" on public.products for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "products admin delete" on public.products;
create policy "products admin delete" on public.products for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists "product options member read" on public.product_options;
create policy "product options member read" on public.product_options for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "product options admin write" on public.product_options;
create policy "product options admin write" on public.product_options for all
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "option values member read" on public.product_option_values;
create policy "option values member read" on public.product_option_values for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "option values admin write" on public.product_option_values;
create policy "option values admin write" on public.product_option_values for all
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "staff profiles member read" on public.staff_profiles;
create policy "staff profiles member read" on public.staff_profiles for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "staff profiles admin write" on public.staff_profiles;
create policy "staff profiles admin write" on public.staff_profiles for all
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "customizations admin insert" on public.store_customizations;
create policy "customizations admin insert" on public.store_customizations for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "customizations admin update" on public.store_customizations;
create policy "customizations admin update" on public.store_customizations for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "scanner devices admin write" on public.scanner_devices;
create policy "scanner devices admin write" on public.scanner_devices for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "scanner devices admin update" on public.scanner_devices;
create policy "scanner devices admin update" on public.scanner_devices for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists "scan events member read" on public.scanner_scan_events;
create policy "scan events member read" on public.scanner_scan_events for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "order events member read" on public.order_status_events;
create policy "order events member read" on public.order_status_events for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

drop policy if exists "promotions public read" on public.promotions;
create policy "promotions public read" on public.promotions for select
using (
  (is_active = true and starts_at <= now() and (ends_at is null or ends_at >= now()))
  or public.is_platform_super_admin()
);

drop policy if exists "redemptions super admin read" on public.license_promotion_redemptions;
create policy "redemptions super admin read" on public.license_promotion_redemptions for select
using (public.is_platform_super_admin());

drop policy if exists "platform settings super admin read" on public.platform_settings;
create policy "platform settings super admin read" on public.platform_settings for select
using (public.is_platform_super_admin());

drop policy if exists "platform settings super admin update" on public.platform_settings;
create policy "platform settings super admin update" on public.platform_settings for update
using (public.is_platform_super_admin())
with check (public.is_platform_super_admin());

-- No SELECT policies for scanner pairing tokens or device sessions: only the
-- server service role reads them. Token hashes are never exposed to browsers.

-- ---------------------------------------------------------------------------
-- 7. Storage for tenant-scoped assets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('tenant-assets', 'tenant-assets', true)
on conflict (id) do update set public = true;

drop policy if exists "omzetara tenant asset read" on storage.objects;
create policy "omzetara tenant asset read" on storage.objects for select
using (
  bucket_id = 'tenant-assets'
  and (
    public.is_platform_super_admin()
    or public.is_tenant_member(public.storage_tenant_id(name))
  )
);

drop policy if exists "omzetara tenant asset insert" on storage.objects;
create policy "omzetara tenant asset insert" on storage.objects for insert
with check (
  bucket_id = 'tenant-assets'
  and public.is_tenant_admin(public.storage_tenant_id(name))
);

drop policy if exists "omzetara tenant asset update" on storage.objects;
create policy "omzetara tenant asset update" on storage.objects for update
using (
  bucket_id = 'tenant-assets'
  and public.is_tenant_admin(public.storage_tenant_id(name))
)
with check (
  bucket_id = 'tenant-assets'
  and public.is_tenant_admin(public.storage_tenant_id(name))
);

drop policy if exists "omzetara tenant asset delete" on storage.objects;
create policy "omzetara tenant asset delete" on storage.objects for delete
using (
  bucket_id = 'tenant-assets'
  and public.is_tenant_admin(public.storage_tenant_id(name))
);

-- ---------------------------------------------------------------------------
-- 8. Defaults
-- ---------------------------------------------------------------------------
insert into public.platform_settings (id, trial_days, grace_days, bonus_days, bonus_enabled)
values (1, 90, 7, 60, true)
on conflict (id) do nothing;

-- Suggested launch plans are intentionally in supabase/seed.sql, not here,
-- so pricing remains operator-configurable and is never hardcoded in the app.
