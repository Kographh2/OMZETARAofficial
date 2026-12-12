-- OMZETARA starter schema.
-- Review and adapt to the existing Supabase project before applying.
-- Enable RLS and test policies in staging before production.

create extension if not exists pgcrypto;

create type public.platform_role as enum ('platform_super_admin');
create type public.tenant_role as enum ('tenant_admin', 'cashier');
create type public.tenant_status as enum ('active','past_due','grace_period','read_only','suspended','blocked','closed');
create type public.license_status as enum ('trial','active','expired','suspended','revoked');
create type public.order_status as enum ('pending','accepted','preparing','ready','completed','cancelled');
create type public.payment_status as enum ('created','awaiting_customer','processing','paid','failed','expired','cancelled','refunded','under_review');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role public.platform_role not null default 'platform_super_admin',
  created_at timestamptz not null default now()
);

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id),
  name text not null,
  slug text not null unique,
  description text,
  status public.tenant_status not null default 'active',
  ordering_enabled boolean not null default true,
  timezone text not null default 'Asia/Jakarta',
  currency char(3) not null default 'IDR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_slug_format check (slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$')
);

create table public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.tenant_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_idr bigint not null check (price_idr >= 0),
  duration_days integer not null default 30 check (duration_days > 0),
  max_branches integer,
  max_cashiers integer,
  max_products integer,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.licenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  plan_id uuid references public.plans(id),
  status public.license_status not null default 'trial',
  trial_started_at timestamptz,
  paid_period_start timestamptz,
  paid_period_end timestamptz,
  bonus_days integer not null default 0 check (bonus_days >= 0),
  expires_at timestamptz,
  activated_by uuid references public.profiles(id),
  activation_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  description text,
  price_idr bigint not null check (price_idr >= 0),
  image_path text,
  is_available boolean not null default true,
  stock_quantity numeric(14,3),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  role public.tenant_role not null default 'cashier',
  branch_id uuid references public.branches(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  order_number text not null,
  source text not null default 'pos' check (source in ('pos','self_order')),
  order_type text not null default 'takeaway' check (order_type in ('dine_in','takeaway','pickup')),
  customer_name text,
  customer_contact text,
  status public.order_status not null default 'pending',
  subtotal_idr bigint not null default 0 check (subtotal_idr >= 0),
  discount_idr bigint not null default 0 check (discount_idr >= 0),
  tax_idr bigint not null default 0 check (tax_idr >= 0),
  service_charge_idr bigint not null default 0 check (service_charge_idr >= 0),
  total_idr bigint not null default 0 check (total_idr >= 0),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (tenant_id, order_number)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  unit_price_idr bigint not null check (unit_price_idr >= 0),
  quantity numeric(14,3) not null check (quantity > 0),
  line_total_idr bigint not null check (line_total_idr >= 0),
  notes text
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_reference text,
  idempotency_key text not null,
  amount_idr bigint not null check (amount_idr >= 0),
  status public.payment_status not null default 'created',
  payment_method text,
  raw_event_redacted jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, idempotency_key)
);

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  provider_reference text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_status text not null default 'received',
  redacted_payload jsonb,
  unique (provider, provider_event_id)
);

create table public.store_customizations (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  logo_path text,
  banner_path text,
  primary_color text,
  accent_color text,
  font_mode text not null default 'default' check (font_mode in ('default','google','custom')),
  font_family text,
  font_path text,
  updated_at timestamptz not null default now()
);

create table public.scanner_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  device_name text not null,
  device_type text not null check (device_type in ('phone_camera','hid_scanner')),
  status text not null default 'unpaired',
  paired_at timestamptz,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.scanner_pairing_tokens (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  device_id uuid references public.scanner_devices(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.tenant_finance_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  entry_type text not null check (entry_type in ('income','expense','adjustment','reversal')),
  category text not null,
  amount_idr bigint not null check (amount_idr >= 0),
  description text,
  reference_type text,
  reference_id uuid,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.platform_finance_entries (
  id uuid primary key default gen_random_uuid(),
  entry_type text not null check (entry_type in ('income','expense','adjustment','reversal')),
  category text not null,
  amount_idr bigint not null check (amount_idr >= 0),
  description text,
  reference_type text,
  reference_id uuid,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id),
  tenant_id uuid references public.tenants(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  reason text,
  metadata_redacted jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_memberships_user on public.tenant_memberships(user_id);
create index idx_products_tenant on public.products(tenant_id);
create index idx_orders_tenant_created on public.orders(tenant_id, created_at desc);
create index idx_payments_tenant_created on public.payments(tenant_id, created_at desc);
create index idx_licenses_tenant_expiry on public.licenses(tenant_id, expires_at);
create index idx_audit_tenant_created on public.audit_logs(tenant_id, created_at desc);

-- Enable RLS. Policies must be completed and tested before production.
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.plans enable row level security;
alter table public.licenses enable row level security;
alter table public.branches enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.store_customizations enable row level security;
alter table public.scanner_devices enable row level security;
alter table public.scanner_pairing_tokens enable row level security;
alter table public.tenant_finance_entries enable row level security;
alter table public.platform_finance_entries enable row level security;
alter table public.audit_logs enable row level security;

-- Helper functions with fixed search_path.
create or replace function public.is_platform_super_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = auth.uid()
  );
$$;

create or replace function public.is_tenant_member(target_tenant uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = target_tenant
      and tm.user_id = auth.uid()
      and tm.is_active = true
  );
$$;

-- Minimal tenant policies. Extend with role-specific write policies.
create policy "tenant members read own tenant"
on public.tenants for select
using (public.is_tenant_member(id) or owner_user_id = auth.uid() or public.is_platform_super_admin());

create policy "tenant members read own membership"
on public.tenant_memberships for select
using (user_id = auth.uid() or public.is_platform_super_admin());

create policy "tenant members read categories"
on public.categories for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read products"
on public.products for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read branches"
on public.branches for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read orders"
on public.orders for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read order items"
on public.order_items for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read own payments"
on public.payments for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read own customization"
on public.store_customizations for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read own scanner devices"
on public.scanner_devices for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "tenant members read own finance"
on public.tenant_finance_entries for select
using (public.is_tenant_member(tenant_id) or public.is_platform_super_admin());

create policy "super admin reads platform finance"
on public.platform_finance_entries for select
using (public.is_platform_super_admin());

create policy "super admin reads audit logs"
on public.audit_logs for select
using (public.is_platform_super_admin() or (tenant_id is not null and public.is_tenant_member(tenant_id)));

-- NOTE: This is a starter migration, not a production-complete authorization model.
-- Add INSERT/UPDATE/DELETE policies by role and implement public ordering through
-- server-side functions/route handlers with strict validation and rate limiting.
-- Do not grant anon direct access to tenant-sensitive tables.
