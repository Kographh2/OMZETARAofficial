alter table public.orders
  add column if not exists platform_fee_idr bigint not null default 0
  check (platform_fee_idr >= 0);

alter table public.tenant_settings
  alter column tax_percent set default 1;

update public.tenant_settings
set tax_percent = 1,
    tax_inclusive = false;

alter table public.tenant_settings
  drop constraint if exists tenant_settings_tax_percent_check;

alter table public.tenant_settings
  add constraint tenant_settings_tax_percent_fixed check (tax_percent = 1);

alter table public.tenant_settings
  add constraint tenant_settings_tax_inclusive_fixed check (tax_inclusive = false);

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
  v_tax_base bigint;
  v_platform_fee bigint := 50;
  v_tax_percent numeric := 1;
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

  select * into v_settings from public.tenant_settings where tenant_id = p_tenant_id;
  if not found then raise exception 'SETTINGS_MISSING'; end if;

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
  v_service := round(v_taxable * greatest(0, v_settings.service_charge_percent) / 100);
  v_tax_base := v_taxable + v_service;
  v_tax := round(v_tax_base * v_tax_percent / 100);
  v_total := v_tax_base + v_tax + v_platform_fee;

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

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    reference_type, reference_id, idempotency_key, created_by
  ) values (
    p_tenant_id, 'income', 'sales',
    greatest(0, v_order.total_idr - v_platform_fee),
    'Pembayaran pesanan ' || v_order.order_number ||
      case when v_platform_fee > 0 then ' (tidak termasuk biaya platform)' else '' end,
    'order', p_order_id, 'order-paid:' || p_order_id::text, p_actor_user_id
  )
  on conflict (tenant_id, idempotency_key) do nothing;

  if v_platform_fee > 0 then
    insert into public.platform_finance_entries (
      entry_type, category, amount_idr, description, reference_type,
      reference_id, idempotency_key, created_by
    ) values (
      'income', 'order_fee', v_platform_fee,
      'Biaya platform pesanan ' || v_order.order_number,
      'order', p_order_id, 'order-fee:' || p_order_id::text, p_actor_user_id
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
      'platform_fee_idr', v_platform_fee
    )
  );

  return v_paid_id;
end;
$$;

revoke all on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) to service_role;
grant execute on function public.settle_order_payment(uuid, uuid, uuid, text, text, text, text, uuid, jsonb) to service_role;
