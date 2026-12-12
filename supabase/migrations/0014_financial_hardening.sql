-- 0014_financial_hardening.sql
-- Removes the automatic 1% tax, moves the Rp50 platform fee off the customer
-- total and onto the tenant payout, adds branch-level tax/service settings,
-- an order settlement ledger, and HPP/ingredient price-history tables.

begin;

-- ---------------------------------------------------------------------------
-- Platform fee is owned by the platform, never by the buyer.
-- ---------------------------------------------------------------------------
alter table public.platform_settings
  add column if not exists platform_fee_per_transaction_idr bigint not null default 50
  check (platform_fee_per_transaction_idr >= 0);

update public.platform_settings
set platform_fee_per_transaction_idr = 50
where id = 1;

-- ---------------------------------------------------------------------------
-- Tax / service ownership: tenant admin (or a permitted branch admin) sets the
-- values. There is no hidden default tax any more.
-- ---------------------------------------------------------------------------
alter table public.tenant_settings
  add column if not exists tax_enabled boolean not null default false,
  add column if not exists tax_name text not null default 'Pajak',
  add column if not exists service_charge_enabled boolean not null default false,
  add column if not exists service_charge_mode text not null default 'percent'
    check (service_charge_mode in ('percent', 'amount')),
  add column if not exists service_charge_value numeric(7,2) not null default 0
    check (service_charge_value >= 0);

-- The 0008 migration forced 1% and a fixed tax-inclusive flag. Drop those
-- constraints and reset the stored value so old rows do not silently keep 1%.
alter table public.tenant_settings
  alter column tax_percent set default 0,
  drop constraint if exists tenant_settings_tax_percent_fixed,
  drop constraint if exists tenant_settings_tax_inclusive_fixed;

update public.tenant_settings
set tax_percent = 0,
    tax_enabled = false,
    tax_name = 'Pajak',
    service_charge_enabled = coalesce(service_charge_percent, 0) > 0,
    service_charge_mode = 'percent',
    service_charge_value = coalesce(service_charge_percent, 0),
    service_charge_percent = coalesce(service_charge_percent, 0);

-- Branch overrides. A branch inherits the tenant values when its row is absent.
create table if not exists public.branch_settings (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  tax_enabled boolean not null default false,
  tax_name text not null default 'Pajak',
  tax_percent numeric(5,2) not null default 0 check (tax_percent >= 0 and tax_percent <= 100),
  service_charge_enabled boolean not null default false,
  service_charge_mode text not null default 'percent' check (service_charge_mode in ('percent', 'amount')),
  service_charge_value numeric(7,2) not null default 0 check (service_charge_value >= 0),
  store_latitude double precision check (store_latitude between -90 and 90),
  store_longitude double precision check (store_longitude between -180 and 180),
  store_location_accuracy_m numeric(10,2) check (store_location_accuracy_m >= 0),
  store_location_updated_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (branch_id),
  unique (tenant_id, branch_id)
);

alter table public.staff_profiles
  add column if not exists can_manage_branch_settings boolean not null default false;

-- Customer-facing orders no longer include the platform fee; it is deducted
-- from the tenant payout when the payment settles.
alter table public.orders
  add column if not exists refunded_at timestamptz;

-- One authoritative settlement per paid order. This is the record the finance
-- report uses for gross, fee and net revenue.
create table if not exists public.order_settlements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  order_id uuid not null references public.orders(id) on delete cascade,
  payment_id uuid references public.payments(id) on delete set null,
  customer_total_idr bigint not null check (customer_total_idr >= 0),
  platform_fee_idr bigint not null default 0 check (platform_fee_idr >= 0),
  tenant_net_idr bigint not null check (tenant_net_idr >= 0),
  payment_status text not null default 'paid'
    check (payment_status in ('paid', 'refunded')),
  settled_at timestamptz not null default now(),
  reversed_at timestamptz,
  reversal_reason text,
  unique (order_id)
);

create index if not exists order_settlements_tenant_created_idx
  on public.order_settlements (tenant_id, settled_at desc);
create index if not exists order_settlements_branch_idx
  on public.order_settlements (tenant_id, branch_id, settled_at desc);

-- ---------------------------------------------------------------------------
-- HPP: ingredients, price history, calculations and item lines.
-- ---------------------------------------------------------------------------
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

create index if not exists raw_material_prices_material_idx
  on public.raw_material_prices (tenant_id, raw_material_id, created_at desc);

create table if not exists public.hpp_calculations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  yield_quantity numeric(12,3) not null check (yield_quantity > 0),
  packaging_cost_idr bigint not null default 0 check (packaging_cost_idr >= 0),
  extra_production_cost_idr bigint not null default 0 check (extra_production_cost_idr >= 0),
  target_margin_percent numeric(5,2) not null default 0 check (target_margin_percent >= 0 and target_margin_percent < 100),
  sale_price_idr bigint check (sale_price_idr is null or sale_price_idr >= 0),
  status text not null default 'active' check (status in ('active', 'archived')),
  last_calculated_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hpp_calculations_tenant_idx
  on public.hpp_calculations (tenant_id, status, updated_at desc);

create table if not exists public.hpp_calculation_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  calculation_id uuid not null references public.hpp_calculations(id) on delete cascade,
  raw_material_id uuid references public.raw_materials(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  unit text not null default 'pcs' check (length(trim(unit)) between 1 and 30),
  quantity numeric(12,3) not null check (quantity >= 0),
  unit_price_idr bigint not null check (unit_price_idr >= 0),
  price_source text not null default 'manual' check (price_source in ('manual', 'raw_material_price')),
  created_at timestamptz not null default now()
);

create index if not exists hpp_calculation_items_calc_idx
  on public.hpp_calculation_items (tenant_id, calculation_id, id);

-- ---------------------------------------------------------------------------
-- RLS for every new/changed tenant-owned table.
-- ---------------------------------------------------------------------------
alter table public.branch_settings enable row level security;
alter table public.order_settlements enable row level security;
alter table public.raw_materials enable row level security;
alter table public.raw_material_prices enable row level security;
alter table public.hpp_calculations enable row level security;
alter table public.hpp_calculation_items enable row level security;

drop policy if exists "branch settings member read" on public.branch_settings;
create policy "branch settings member read" on public.branch_settings
  for select to authenticated
  using (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = branch_settings.tenant_id and tm.user_id = auth.uid() and tm.is_active
  ));

drop policy if exists "branch settings admin write" on public.branch_settings;
create policy "branch settings admin write" on public.branch_settings
  for all to authenticated
  using (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = branch_settings.tenant_id and tm.user_id = auth.uid()
      and tm.is_active and tm.role = 'tenant_admin'
  ))
  with check (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = branch_settings.tenant_id and tm.user_id = auth.uid()
      and tm.is_active and tm.role = 'tenant_admin'
  ));

drop policy if exists "settlements member read" on public.order_settlements;
create policy "settlements member read" on public.order_settlements
  for select to authenticated
  using (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = order_settlements.tenant_id and tm.user_id = auth.uid() and tm.is_active
  ));

drop policy if exists "settlements admin write" on public.order_settlements;
create policy "settlements admin write" on public.order_settlements
  for all to authenticated
  using (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = order_settlements.tenant_id and tm.user_id = auth.uid()
      and tm.is_active and tm.role = 'tenant_admin'
  ))
  with check (exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = order_settlements.tenant_id and tm.user_id = auth.uid()
      and tm.is_active and tm.role = 'tenant_admin'
  ));

do $$
declare
  t text;
begin
  FOREACH t IN ARRAY ARRAY['raw_materials', 'raw_material_prices', 'hpp_calculations', 'hpp_calculation_items']
  LOOP
    execute format('drop policy if exists "%s member read" on public.%I', t, t);
    execute format(
      'create policy "%s member read" on public.%I for select to authenticated using (exists (select 1 from public.tenant_memberships tm where tm.tenant_id = %I.tenant_id and tm.user_id = auth.uid() and tm.is_active))',
      t, t, t
    );
    execute format('drop policy if exists "%s admin write" on public.%I', t, t);
    execute format(
      'create policy "%s admin write" on public.%I for all to authenticated using (exists (select 1 from public.tenant_memberships tm where tm.tenant_id = %I.tenant_id and tm.user_id = auth.uid() and tm.is_active and tm.role = %L)) with check (exists (select 1 from public.tenant_memberships tm where tm.tenant_id = %I.tenant_id and tm.user_id = auth.uid() and tm.is_active and tm.role = %L))',
      t, t, t, 'tenant_admin', t, 'tenant_admin'
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- create_order: customer total excludes the platform fee; tax/service come
-- from tenant or branch settings; the fee is deducted on settlement.
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  p_tenant_id uuid,
  p_branch_id uuid,
  p_source text,
  p_order_type text,
  p_customer_name text,
  p_customer_contact text,
  p_notes text,
  p_items jsonb,
  p_discount jsonb,
  p_actor_user_id uuid,
  p_actor_role text,
  p_idempotency_key text,
  p_payment_method text default null,
  p_payment_provider text default null,
  p_payment_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant public.tenants%rowtype;
  v_tenant_settings public.tenant_settings%rowtype;
  v_branch_settings public.branch_settings%rowtype;
  v_settings public.tenant_settings%rowtype;
  v_order public.orders%rowtype;
  v_existing public.orders%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity numeric;
  v_option_ids uuid[];
  v_value_ids uuid[];
  v_value record;
  v_snapshot jsonb;
  v_unit_price bigint;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_discount bigint := 0;
  v_service bigint := 0;
  v_tax bigint := 0;
  v_total bigint := 0;
  v_taxable bigint;
  v_platform_fee bigint;
  v_tax_percent numeric := 0;
  v_tax_enabled boolean := false;
  v_service_enabled boolean := false;
  v_service_mode text := 'percent';
  v_service_value numeric := 0;
  v_order_number text;
  v_payment_id uuid;
  v_paid boolean := false;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_item_count integer;
  v_required_option record;
  v_selected_option_ids uuid[];
  v_option_count integer;
  v_license_ok boolean := false;
  v_grace_days integer := 7;
  v_lines jsonb := '[]'::jsonb;
begin
  if p_source not in ('pos', 'self_order') then raise exception 'INVALID_SOURCE'; end if;
  if p_order_type not in ('dine_in', 'takeaway', 'pickup') then raise exception 'INVALID_ORDER_TYPE'; end if;
  if v_key is null then raise exception 'IDEMPOTENCY_REQUIRED'; end if;
  if p_payment_method is not null and p_payment_method not in ('cash', 'transfer', 'qris_sandbox', 'unpaid') then
    raise exception 'INVALID_PAYMENT_METHOD';
  end if;

  select * into v_tenant from public.tenants where id = p_tenant_id for update;
  if not found then raise exception 'TENANT_NOT_FOUND'; end if;
  if v_tenant.status in ('suspended', 'blocked', 'closed', 'read_only') then
    raise exception 'TENANT_NOT_WRITABLE';
  end if;

  select * into v_tenant_settings from public.tenant_settings where tenant_id = p_tenant_id;
  if not found then raise exception 'SETTINGS_MISSING'; end if;

  if p_branch_id is not null then
    select * into v_branch_settings
    from public.branch_settings
    where tenant_id = p_tenant_id and branch_id = p_branch_id;
    if found then
      v_settings := v_tenant_settings;
      v_settings.tax_enabled := v_branch_settings.tax_enabled;
      v_settings.tax_name := v_branch_settings.tax_name;
      v_settings.tax_percent := v_branch_settings.tax_percent;
      v_settings.service_charge_enabled := v_branch_settings.service_charge_enabled;
      v_settings.service_charge_mode := v_branch_settings.service_charge_mode;
      v_settings.service_charge_value := v_branch_settings.service_charge_value;
      v_settings.service_charge_percent := v_branch_settings.service_charge_value;
    else
      v_settings := v_tenant_settings;
    end if;
  else
    v_settings := v_tenant_settings;
  end if;

  select coalesce((select grace_days from public.platform_settings where id = 1), 7) into v_grace_days;

  select exists (
    select 1 from public.licenses l
    where l.tenant_id = p_tenant_id
      and l.status in ('trial', 'active')
      and l.expires_at is not null
      and l.expires_at + make_interval(days => v_grace_days) > now()
  ) into v_license_ok;

  if p_source = 'self_order' then
    if v_tenant.status <> 'active' then raise exception 'TENANT_NOT_ACTIVE'; end if;
    if not v_license_ok then raise exception 'LICENSE_INACTIVE'; end if;
    if not v_tenant.ordering_enabled or not v_settings.accept_orders then
      raise exception 'ORDERING_DISABLED';
    end if;
    if not (v_settings.allow_dine_in or v_settings.allow_takeaway or v_settings.allow_pickup) then
      raise exception 'ORDERING_DISABLED';
    end if;
    if p_order_type = 'dine_in' and not v_settings.allow_dine_in then raise exception 'ORDER_TYPE_DISABLED'; end if;
    if p_order_type = 'takeaway' and not v_settings.allow_takeaway then raise exception 'ORDER_TYPE_DISABLED'; end if;
    if p_order_type = 'pickup' and not v_settings.allow_pickup then raise exception 'ORDER_TYPE_DISABLED'; end if;
    if p_discount is not null and coalesce((p_discount ->> 'value')::numeric, 0) > 0 then
      raise exception 'DISCOUNT_NOT_ALLOWED';
    end if;
  else
    if not v_license_ok and v_tenant.status not in ('grace_period', 'past_due') then
      raise exception 'LICENSE_INACTIVE';
    end if;
    if p_actor_user_id is null or not exists (
      select 1 from public.tenant_memberships tm
      where tm.tenant_id = p_tenant_id and tm.user_id = p_actor_user_id and tm.is_active
    ) then
      raise exception 'ACTOR_NOT_MEMBER';
    end if;
    if p_discount is not null and coalesce((p_discount ->> 'value')::numeric, 0) > 0
       and p_actor_role = 'cashier' and not v_settings.cashier_can_discount then
      raise exception 'DISCOUNT_NOT_ALLOWED';
    end if;
  end if;

  if p_branch_id is not null and not exists (
    select 1 from public.branches where id = p_branch_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'BRANCH_NOT_FOUND';
  end if;

  select * into v_existing
  from public.orders
  where tenant_id = p_tenant_id and idempotency_key = v_key;
  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'public_token', v_existing.public_token,
      'total_idr', v_existing.total_idr,
      'paid', v_existing.paid_at is not null,
      'replayed', true
    );
  end if;

  v_item_count := jsonb_array_length(coalesce(p_items, '[]'::jsonb));
  if v_item_count < 1 or v_item_count > 50 then raise exception 'INVALID_ITEM_COUNT'; end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_quantity := coalesce((v_item ->> 'quantity')::numeric, 0);
    if v_quantity <= 0 or v_quantity > 100 then raise exception 'INVALID_QUANTITY'; end if;

    select * into v_product
    from public.products
    where id = (v_item ->> 'productId')::uuid
      and tenant_id = p_tenant_id
      and is_available = true;
    if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;

    select coalesce(array_agg(value::uuid), array[]::uuid[]) into v_option_ids
    from jsonb_array_elements_text(coalesce(v_item -> 'optionValueIds', '[]'::jsonb)) as value;

    if coalesce(array_length(v_option_ids, 1), 0) > 20 then raise exception 'TOO_MANY_OPTIONS'; end if;

    v_snapshot := '[]'::jsonb;
    v_unit_price := v_product.price_idr;
    v_selected_option_ids := array[]::uuid[];

    if coalesce(array_length(v_option_ids, 1), 0) > 0 then
      select count(*) into v_option_count
      from public.product_option_values pov
      join public.product_options po on po.id = pov.option_id
      where pov.id = any(v_option_ids)
        and pov.tenant_id = p_tenant_id
        and po.tenant_id = p_tenant_id
        and po.product_id = v_product.id
        and pov.is_available = true;

      if v_option_count <> array_length(v_option_ids, 1) then raise exception 'INVALID_OPTION'; end if;

      for v_value in
        select pov.id, pov.name as value_name, pov.price_delta_idr,
               po.id as option_id, po.name as option_name
        from public.product_option_values pov
        join public.product_options po on po.id = pov.option_id
        where pov.id = any(v_option_ids)
      loop
        v_unit_price := v_unit_price + v_value.price_delta_idr;
        v_selected_option_ids := array_append(v_selected_option_ids, v_value.option_id);
        v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
          'name', v_value.option_name,
          'value', v_value.value_name,
          'priceDeltaIdr', v_value.price_delta_idr
        ));
      end loop;
    end if;

    for v_required_option in
      select po.id, po.name
      from public.product_options po
      where po.product_id = v_product.id
        and po.tenant_id = p_tenant_id
        and po.is_required = true
        and not (po.id = any(v_selected_option_ids))
    loop
      raise exception 'REQUIRED_OPTION_MISSING: %', v_required_option.name;
    end loop;

    v_unit_price := greatest(0, v_unit_price);
    v_line_total := round(v_unit_price * v_quantity);
    v_subtotal := v_subtotal + v_line_total;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id,
      'name', v_product.name,
      'unit_price_idr', v_unit_price,
      'quantity', v_quantity,
      'line_total_idr', v_line_total,
      'options_snapshot', v_snapshot,
      'notes', nullif(trim(coalesce(v_item ->> 'notes', '')), '')
    ));
  end loop;

  if p_source = 'self_order' and v_subtotal < v_settings.min_order_idr then
    raise exception 'MIN_ORDER_NOT_MET';
  end if;

  if p_discount is not null then
    if (p_discount ->> 'type') = 'percent' then
      v_discount := round(v_subtotal * least(100, greatest(0, coalesce((p_discount ->> 'value')::numeric, 0))) / 100);
    elsif (p_discount ->> 'type') = 'amount' then
      v_discount := round(greatest(0, coalesce((p_discount ->> 'value')::numeric, 0)));
    end if;
  end if;
  v_discount := least(v_subtotal, greatest(0, v_discount));
  v_taxable := v_subtotal - v_discount;

  v_tax_enabled := coalesce(v_settings.tax_enabled, false);
  v_tax_percent := coalesce(v_settings.tax_percent, 0);
  v_service_enabled := coalesce(v_settings.service_charge_enabled, false);
  v_service_mode := coalesce(v_settings.service_charge_mode, 'percent');
  v_service_value := coalesce(v_settings.service_charge_value, v_settings.service_charge_percent, 0);

  if v_service_enabled then
    if v_service_mode = 'amount' then
      v_service := round(greatest(0, v_service_value));
    else
      v_service := round(v_taxable * greatest(0, v_service_value) / 100);
    end if;
  else
    v_service := 0;
  end if;

  if v_tax_enabled then
    v_tax := round(v_taxable * greatest(0, v_tax_percent) / 100);
  else
    v_tax := 0;
  end if;

  -- Customer pays merchandise + service + tax only. The platform fee is NOT
  -- part of this total.
  v_total := v_taxable + v_service + v_tax;

  select coalesce(platform_fee_per_transaction_idr, 50) into v_platform_fee
  from public.platform_settings where id = 1;
  v_platform_fee := case when v_total > 0 then coalesce(v_platform_fee, 50) else 0 end;

  v_order_number := public.allocate_order_number(p_tenant_id, 'ORD');

  insert into public.orders (
    tenant_id, branch_id, order_number, source, order_type,
    customer_name, customer_contact, status, subtotal_idr, discount_idr,
    tax_idr, service_charge_idr, platform_fee_idr, total_idr, notes,
    idempotency_key, created_by
  ) values (
    p_tenant_id, p_branch_id, v_order_number, p_source, p_order_type,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    nullif(trim(coalesce(p_customer_contact, '')), ''),
    'pending', v_subtotal, v_discount, v_tax, v_service, v_platform_fee,
    v_total, nullif(trim(coalesce(p_notes, '')), ''), v_key, p_actor_user_id
  )
  on conflict (tenant_id, idempotency_key) where idempotency_key is not null do nothing
  returning * into v_order;

  if v_order.id is null then
    select * into v_existing from public.orders where tenant_id = p_tenant_id and idempotency_key = v_key;
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'public_token', v_existing.public_token,
      'total_idr', v_existing.total_idr,
      'paid', v_existing.paid_at is not null,
      'replayed', true
    );
  end if;

  insert into public.order_items (
    order_id, tenant_id, product_id, product_name_snapshot,
    unit_price_idr, quantity, line_total_idr, options_snapshot, notes
  )
  select
    v_order.id, p_tenant_id,
    (line ->> 'product_id')::uuid,
    line ->> 'name',
    (line ->> 'unit_price_idr')::bigint,
    (line ->> 'quantity')::numeric,
    (line ->> 'line_total_idr')::bigint,
    coalesce(line -> 'options_snapshot', '[]'::jsonb),
    nullif(trim(coalesce(line ->> 'notes', '')), '')
  from jsonb_array_elements(v_lines) as line;

  insert into public.order_status_events (tenant_id, order_id, from_status, to_status, actor_user_id, note)
  values (p_tenant_id, v_order.id, null, 'pending', p_actor_user_id, 'Pesanan dibuat');

  if p_payment_method = 'cash' then
    v_payment_id := public.settle_order_payment(
      p_tenant_id, v_order.id, null, 'manual', null, 'cash',
      'order:' || v_order.id::text || ':cash', p_actor_user_id,
      jsonb_build_object('source', p_source)
    );
    v_paid := true;
  elsif p_payment_method in ('transfer', 'qris_sandbox') then
    insert into public.payments (
      tenant_id, order_id, provider, provider_reference, idempotency_key,
      amount_idr, status, payment_method, metadata
    ) values (
      p_tenant_id, v_order.id,
      coalesce(nullif(p_payment_provider, ''), 'manual'),
      nullif(trim(coalesce(p_payment_reference, '')), ''),
      'order:' || v_order.id::text || ':' || p_payment_method,
      v_total, 'awaiting_customer', p_payment_method,
      jsonb_build_object('source', p_source)
    ) on conflict (tenant_id, idempotency_key) do nothing;
  end if;

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted)
  values (
    p_actor_user_id, p_tenant_id, 'order.created', 'order', v_order.id::text,
    jsonb_build_object(
      'source', p_source,
      'total_idr', v_total,
      'platform_fee_idr', v_platform_fee,
      'item_count', v_item_count
    )
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'public_token', v_order.public_token,
    'total_idr', v_total,
    'paid', v_paid,
    'replayed', false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- settle_order_payment: record gross sales, the platform fee separately, and
-- the tenant net payout. Idempotent per order/payment.
-- ---------------------------------------------------------------------------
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
  v_platform_fee bigint := 0;
  v_net bigint := 0;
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

  v_platform_fee := coalesce(v_order.platform_fee_idr, 0);
  v_net := greatest(0, v_order.total_idr - v_platform_fee);

  insert into public.order_settlements (
    tenant_id, branch_id, order_id, payment_id,
    customer_total_idr, platform_fee_idr, tenant_net_idr, payment_status, settled_at
  ) values (
    p_tenant_id, v_order.branch_id, p_order_id, v_paid_id,
    v_order.total_idr, v_platform_fee, v_net, 'paid', now()
  )
  on conflict (order_id) do nothing;

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    reference_type, reference_id, idempotency_key, created_by
  ) values (
    p_tenant_id, 'income', 'sales', v_order.total_idr,
    'Pembayaran pesanan ' || v_order.order_number,
    'order', p_order_id, 'order-paid-gross:' || p_order_id::text, p_actor_user_id
  )
  on conflict (tenant_id, idempotency_key) do nothing;

  if v_platform_fee > 0 then
    insert into public.tenant_finance_entries (
      tenant_id, entry_type, category, amount_idr, description,
      reference_type, reference_id, idempotency_key, created_by
    ) values (
      p_tenant_id, 'expense', 'platform_fee', v_platform_fee,
      'Biaya platform pesanan ' || v_order.order_number || ' (dipotong dari pendapatan toko)',
      'order', p_order_id, 'order-fee:' || p_order_id::text, p_actor_user_id
    )
    on conflict (tenant_id, idempotency_key) do nothing;

    insert into public.platform_finance_entries (
      entry_type, category, amount_idr, description, reference_type,
      reference_id, idempotency_key, created_by
    ) values (
      'income', 'order_fee', v_platform_fee,
      'Biaya platform pesanan ' || v_order.order_number,
      'order', p_order_id, 'platform-order-fee:' || p_order_id::text, p_actor_user_id
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted
  ) values (
    p_actor_user_id, p_tenant_id, 'payment.settled', 'payment', v_paid_id::text,
    jsonb_build_object(
      'order_id', p_order_id,
      'provider', p_provider,
      'method', p_payment_method,
      'customer_total_idr', v_order.total_idr,
      'platform_fee_idr', v_platform_fee,
      'tenant_net_idr', v_net
    )
  );

  return v_paid_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- refund_order: full refund with an auditable reversal of gross sales, fee
-- and platform payout. Calling it twice is idempotent.
-- ---------------------------------------------------------------------------
create or replace function public.refund_order(
  p_tenant_id uuid,
  p_order_id uuid,
  p_actor_user_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_settlement public.order_settlements%rowtype;
  v_payment_id uuid;
  v_net bigint := 0;
begin
  select * into v_order
  from public.orders
  where id = p_order_id and tenant_id = p_tenant_id
  for update;

  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.paid_at is null then raise exception 'ORDER_NOT_PAID'; end if;

  select * into v_settlement
  from public.order_settlements
  where order_id = p_order_id
  for update;

  if not found then raise exception 'SETTLEMENT_NOT_FOUND'; end if;
  if v_settlement.reversed_at is not null then
    select id into v_payment_id from public.payments where id = v_settlement.payment_id;
    return v_payment_id;
  end if;

  v_net := greatest(0, v_settlement.customer_total_idr - v_settlement.platform_fee_idr);

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    reference_type, reference_id, idempotency_key, created_by
  ) values (
    p_tenant_id, 'expense', 'sales_refund', v_settlement.customer_total_idr,
    'Refund pesanan ' || v_order.order_number || coalesce(': ' || p_reason, ''),
    'order', p_order_id, 'order-refund-gross:' || p_order_id::text, p_actor_user_id
  )
  on conflict (tenant_id, idempotency_key) do nothing;

  if v_settlement.platform_fee_idr > 0 then
    insert into public.tenant_finance_entries (
      tenant_id, entry_type, category, amount_idr, description,
      reference_type, reference_id, idempotency_key, created_by
    ) values (
      p_tenant_id, 'expense', 'platform_fee_reversal', v_settlement.platform_fee_idr,
      'Pengembalian biaya platform pesanan ' || v_order.order_number,
      'order', p_order_id, 'order-refund-fee:' || p_order_id::text, p_actor_user_id
    )
    on conflict (tenant_id, idempotency_key) do nothing;

    insert into public.platform_finance_entries (
      entry_type, category, amount_idr, description, reference_type,
      reference_id, idempotency_key, created_by
    ) values (
      'expense', 'order_fee', v_settlement.platform_fee_idr,
      'Pengembalian biaya platform pesanan ' || v_order.order_number,
      'order', p_order_id, 'platform-order-refund:' || p_order_id::text, p_actor_user_id
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;

  update public.order_settlements
  set payment_status = 'refunded',
      reversed_at = now(),
      reversal_reason = p_reason
  where id = v_settlement.id;

  update public.orders
  set refunded_at = coalesce(refunded_at, now())
  where id = p_order_id;

  update public.payments
  set status = 'refunded',
      updated_at = now()
  where id = v_settlement.payment_id and status = 'paid';

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted
  ) values (
    p_actor_user_id, p_tenant_id, 'order.refunded', 'order', p_order_id::text,
    jsonb_build_object(
      'reason', p_reason,
      'customer_total_idr', v_settlement.customer_total_idr,
      'platform_fee_idr', v_settlement.platform_fee_idr,
      'tenant_net_idr', v_net
    )
  );

  select id into v_payment_id from public.payments where id = v_settlement.payment_id;
  return v_payment_id;
end;
$$;

revoke all on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.refund_order(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) to service_role;
grant execute on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) to service_role;
grant execute on function public.refund_order(uuid, uuid, uuid, text) to service_role;

commit;
