-- OMZETARA order and finance workflows.
-- All functions are service-role only. Server actions verify tenant membership,
-- roles, license state, and input validation before calling these RPCs.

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

  if v_settings.tax_percent > 0 then
    v_tax_base := v_taxable + v_service;
    if v_settings.tax_inclusive then
      v_tax := round(v_tax_base - v_tax_base / (1 + v_settings.tax_percent / 100));
      v_total := v_tax_base;
    else
      v_tax := round(v_tax_base * v_settings.tax_percent / 100);
      v_total := v_tax_base + v_tax;
    end if;
  else
    v_total := v_taxable + v_service;
  end if;

  v_order_number := public.allocate_order_number(p_tenant_id, 'ORD');

  insert into public.orders (
    tenant_id, branch_id, order_number, source, order_type,
    customer_name, customer_contact, status, subtotal_idr, discount_idr,
    tax_idr, service_charge_idr, total_idr, notes, idempotency_key, created_by
  ) values (
    p_tenant_id, p_branch_id, v_order_number, p_source, p_order_type,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    nullif(trim(coalesce(p_customer_contact, '')), ''),
    'pending', v_subtotal, v_discount, v_tax, v_service, v_total,
    nullif(trim(coalesce(p_notes, '')), ''), v_key, p_actor_user_id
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
    jsonb_build_object('source', p_source, 'total_idr', v_total, 'item_count', v_item_count)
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

create or replace function public.transition_order_status(
  p_tenant_id uuid,
  p_order_id uuid,
  p_actor_user_id uuid,
  p_actor_role text,
  p_status text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_allowed boolean := false;
begin
  if p_status not in ('accepted', 'preparing', 'ready', 'completed', 'cancelled') then
    raise exception 'INVALID_STATUS';
  end if;
  if p_actor_role not in ('tenant_admin', 'cashier') then raise exception 'INVALID_ROLE'; end if;
  if not exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = p_tenant_id and tm.user_id = p_actor_user_id
      and tm.is_active and tm.role = p_actor_role
  ) then raise exception 'ACTOR_NOT_MEMBER'; end if;

  select * into v_order
  from public.orders
  where id = p_order_id and tenant_id = p_tenant_id
  for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  v_allowed := case v_order.status
    when 'pending' then p_status in ('accepted', 'cancelled')
    when 'accepted' then p_status in ('preparing', 'cancelled')
    when 'preparing' then p_status in ('ready', 'cancelled')
    when 'ready' then p_status in ('completed', 'cancelled')
    else false
  end;
  if not v_allowed then raise exception 'INVALID_TRANSITION'; end if;
  if p_status = 'cancelled' and p_actor_role = 'cashier' and v_order.status <> 'pending' then
    raise exception 'CASHIER_CANNOT_CANCEL';
  end if;

  update public.orders
  set status = p_status,
      cancelled_reason = case when p_status = 'cancelled' then nullif(trim(coalesce(p_note, '')), '') else cancelled_reason end
  where id = p_order_id;

  insert into public.order_status_events (tenant_id, order_id, from_status, to_status, actor_user_id, note)
  values (p_tenant_id, p_order_id, v_order.status, p_status, p_actor_user_id, nullif(trim(coalesce(p_note, '')), ''));

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, reason, metadata_redacted)
  values (p_actor_user_id, p_tenant_id, 'order.status_changed', 'order', p_order_id::text,
    nullif(trim(coalesce(p_note, '')), ''),
    jsonb_build_object('from', v_order.status, 'to', p_status));

  return p_status;
end;
$$;

create or replace function public.record_tenant_finance(
  p_tenant_id uuid,
  p_actor_user_id uuid,
  p_entry_type text,
  p_category text,
  p_amount_idr bigint,
  p_description text default null,
  p_entry_date date default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_key text := coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), gen_random_uuid()::text);
begin
  if p_entry_type not in ('income', 'expense') then raise exception 'INVALID_ENTRY_TYPE'; end if;
  if p_amount_idr is null or p_amount_idr <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if p_category is null or length(trim(p_category)) = 0 then raise exception 'CATEGORY_REQUIRED'; end if;
  if not exists (select 1 from public.tenants where id = p_tenant_id) then raise exception 'TENANT_NOT_FOUND'; end if;

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    entry_date, idempotency_key, created_by
  ) values (
    p_tenant_id, p_entry_type, trim(p_category), p_amount_idr,
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(p_entry_date, (now() at time zone 'Asia/Jakarta')::date),
    v_key, p_actor_user_id
  ) on conflict (tenant_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.tenant_finance_entries
    where tenant_id = p_tenant_id and idempotency_key = v_key;
    return v_id;
  end if;

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted)
  values (p_actor_user_id, p_tenant_id, 'finance.entry_created', 'finance_entry', v_id::text,
    jsonb_build_object('entry_type', p_entry_type, 'amount_idr', p_amount_idr, 'category', p_category));

  return v_id;
end;
$$;

create or replace function public.reverse_tenant_finance(
  p_tenant_id uuid,
  p_actor_user_id uuid,
  p_entry_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.tenant_finance_entries%rowtype;
  v_id uuid;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'REASON_REQUIRED'; end if;
  select * into v_entry from public.tenant_finance_entries
  where id = p_entry_id and tenant_id = p_tenant_id;
  if not found then raise exception 'ENTRY_NOT_FOUND'; end if;
  if v_entry.entry_type = 'reversal' then raise exception 'CANNOT_REVERSE_REVERSAL'; end if;

  insert into public.tenant_finance_entries (
    tenant_id, entry_type, category, amount_idr, description,
    reference_type, reference_id, idempotency_key, created_by
  ) values (
    p_tenant_id, 'reversal', v_entry.category, v_entry.amount_idr,
    'Koreksi: ' || trim(p_reason), 'finance_entry', v_entry.id,
    'reversal:' || v_entry.id::text, p_actor_user_id
  ) on conflict (tenant_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.tenant_finance_entries
    where tenant_id = p_tenant_id and idempotency_key = 'reversal:' || v_entry.id::text;
    return v_id;
  end if;

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, reason, metadata_redacted)
  values (p_actor_user_id, p_tenant_id, 'finance.entry_reversed', 'finance_entry', v_id::text, trim(p_reason),
    jsonb_build_object('original_entry_id', v_entry.id, 'amount_idr', v_entry.amount_idr));

  return v_id;
end;
$$;

revoke all on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.transition_order_status(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.record_tenant_finance(uuid, uuid, text, text, bigint, text, date, text) from public, anon, authenticated;
revoke all on function public.reverse_tenant_finance(uuid, uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.create_order(uuid, uuid, text, text, text, text, text, jsonb, jsonb, uuid, text, text, text, text, text) to service_role;
grant execute on function public.transition_order_status(uuid, uuid, uuid, text, text, text) to service_role;
grant execute on function public.record_tenant_finance(uuid, uuid, text, text, bigint, text, date, text) to service_role;
grant execute on function public.reverse_tenant_finance(uuid, uuid, uuid, text) to service_role;
