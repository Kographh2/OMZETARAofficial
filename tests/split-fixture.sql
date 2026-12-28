-- Disposable PostgreSQL only, after queue-fixture, display-fixture, 0018, 0021 and 0022.
alter table payments add column provider_reference text,add column idempotency_key text,add column updated_at timestamptz,add column paid_at timestamptz,add unique(tenant_id,idempotency_key),alter column id set default gen_random_uuid();
alter table audit_logs add column metadata_redacted jsonb;
alter table orders add column platform_fee_idr bigint default 0,add column tax_idr bigint default 0,add column refunded_at timestamptz,add column customer_name text,add column order_type text,add column notes text;
create table products(id uuid primary key,tenant_id uuid,name text,cost_idr bigint);
create table order_items(id uuid primary key,tenant_id uuid,order_id uuid,product_id uuid,quantity integer,notes text,options_snapshot jsonb,product_name_snapshot text,line_total_idr bigint);
create table licenses(tenant_id uuid,status text,expires_at timestamptz,created_at timestamptz default now());
create table platform_settings(id int,grace_days int);
create table order_settlements(tenant_id uuid,branch_id uuid,order_id uuid unique,payment_id uuid,customer_total_idr bigint,platform_fee_idr bigint,tenant_net_idr bigint,payment_status text,settled_at timestamptz);
create table tenant_finance_entries(tenant_id uuid,entry_type text,category text,amount_idr bigint,description text,reference_type text,reference_id uuid,idempotency_key text,created_by uuid,unique(tenant_id,idempotency_key));
create function public.is_tenant_admin(uuid) returns boolean language sql as $$select $1::text=current_setting('test.admin_tenant',true)$$;

create table if not exists public.raw_materials (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  unit text not null default 'pcs' check (length(trim(unit)) between 1 and 30),
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

create table if not exists public.raw_material_prices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  raw_material_id uuid not null references public.raw_materials(id) on delete cascade,
  price_idr bigint not null check (price_idr >= 0),
  unit text not null,
  note text,
  created_at timestamptz not null default now()
);

