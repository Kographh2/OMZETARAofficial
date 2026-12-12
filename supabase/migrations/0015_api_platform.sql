-- OMZETARA API platform infrastructure (additive).
-- Applies only after 0014_financial_hardening.sql. Existing merchant data is not modified.
-- Security: RLS is enabled on every new table. The API uses the service role server-side;
-- anon/authenticated are deliberately not granted access to platform/device tables.

create table if not exists public.api_applications (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('pos_web','pos_desktop','pos_tablet','customer_display','storefront','internal','third_party')),
  status text not null default 'active' check (status in ('active','suspended','revoked')),
  allowed_scopes text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.api_credentials (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.api_applications(id) on delete cascade,
  name text not null,
  key_hash text not null unique,
  key_prefix text not null,
  scopes text[] not null default '{}'::text[],
  allowed_tenant_ids uuid[] not null default '{}'::uuid[],
  expires_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  revoked_at timestamptz,
  constraint api_credentials_prefix_not_empty check (length(key_prefix) >= 8)
);

create index if not exists idx_api_credentials_application on public.api_credentials (application_id);
create index if not exists idx_api_credentials_expires on public.api_credentials (expires_at) where revoked_at is null;

create table if not exists public.api_request_logs (
  request_id text not null,
  method text not null,
  path text not null,
  status integer not null,
  duration_ms integer not null default 0,
  app_id uuid references public.api_applications(id) on delete set null,
  credential_id uuid references public.api_credentials(id) on delete set null,
  tenant_id uuid references public.tenants(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  error_code text,
  client_ref text,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_logs_created on public.api_request_logs (created_at desc);
create index if not exists idx_api_logs_tenant on public.api_request_logs (tenant_id, created_at desc);
create index if not exists idx_api_logs_credential on public.api_request_logs (credential_id, created_at desc);
create index if not exists idx_api_logs_app on public.api_request_logs (app_id, created_at desc);

create table if not exists public.auth_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  platform text not null default 'web',
  app_version text,
  device_token_hash text not null unique,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.device_registry (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null,
  platform text not null,
  app_version text,
  token_hash text not null unique,
  status text not null default 'active' check (status in ('active','revoked')),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_device_registry_tenant on public.device_registry (tenant_id, created_at desc);

create table if not exists public.customer_displays (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.device_registry(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','approved','revoked')),
  pairing_code_hash text not null,
  pairing_expires_at timestamptz not null,
  session_token_hash text,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_displays_device on public.customer_displays (device_id, status);
create index if not exists idx_customer_displays_tenant on public.customer_displays (tenant_id, created_at desc);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  delta numeric(14,3) not null,
  stock_after numeric(14,3) not null,
  reason text not null check (reason in ('stock_take','purchase','wastage','return','adjustment')),
  note text,
  actor_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_tenant on public.stock_movements (tenant_id, created_at desc);
create index if not exists idx_stock_movements_product on public.stock_movements (product_id, created_at desc);

create table if not exists public.api_rate_limits (
  id uuid primary key default gen_random_uuid(),
  dimension text not null check (dimension in ('ip','credential','application','tenant','endpoint')),
  "limit" integer not null check ("limit" > 0),
  window_seconds integer not null check (window_seconds > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_api_rate_limits_dimension on public.api_rate_limits (dimension) where active;

-- ---------------------------------------------------------------------------
-- Atomic stock adjustment (service role only).
-- ---------------------------------------------------------------------------
create or replace function public.adjust_stock(
  p_tenant_id uuid,
  p_product_id uuid,
  p_delta numeric,
  p_reason text,
  p_note text,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.products%rowtype;
  v_stock numeric;
  v_movement_id uuid;
begin
  if p_delta = 0 then
    raise exception 'INVALID_DELTA';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'PRODUCT_NOT_FOUND';
  end if;

  v_stock := coalesce(v_product.stock_quantity, 0) + p_delta;
  if v_stock < 0 then
    raise exception 'INSUFFICIENT_STOCK';
  end if;

  update public.products
  set stock_quantity = v_stock, updated_at = now()
  where id = p_product_id;

  insert into public.stock_movements (
    tenant_id, product_id, delta, stock_after, reason, note, actor_user_id
  ) values (
    p_tenant_id, p_product_id, p_delta, v_stock, p_reason, p_note, p_actor_user_id
  ) returning id into v_movement_id;

  return jsonb_build_object('stock_quantity', v_stock, 'movement_id', v_movement_id);
end;
$$;

revoke all on function public.adjust_stock(uuid, uuid, numeric, text, text, uuid) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, uuid, numeric, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- RLS: platform tables are service-role only. No anon/authenticated policies.
-- ---------------------------------------------------------------------------
alter table public.api_applications enable row level security;
alter table public.api_credentials enable row level security;
alter table public.api_request_logs enable row level security;
alter table public.auth_devices enable row level security;
alter table public.device_registry enable row level security;
alter table public.customer_displays enable row level security;
alter table public.stock_movements enable row level security;
alter table public.api_rate_limits enable row level security;

revoke all on public.api_applications from anon, authenticated;
revoke all on public.api_credentials from anon, authenticated;
revoke all on public.api_request_logs from anon, authenticated;
revoke all on public.auth_devices from anon, authenticated;
revoke all on public.device_registry from anon, authenticated;
revoke all on public.customer_displays from anon, authenticated;
revoke all on public.stock_movements from anon, authenticated;
revoke all on public.api_rate_limits from anon, authenticated;

commit;
