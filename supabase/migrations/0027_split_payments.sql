begin;
-- One reservation and one settlement per sale. The provider only receives amount_idr.
alter table public.payments
 add column cash_portion_idr bigint not null default 0,
 add column split_actor uuid,
 add constraint split_tender check (
 (cash_portion_idr=0 and split_actor is null) or
 (cash_portion_idr>0 and split_actor is not null and provider is not distinct from 'binderpay'
 and payment_method is not distinct from 'qris' and amount_idr>=100)
 );

create function public.guard_split_tender() returns trigger language plpgsql security definer set search_path='' as $$
declare sale public.orders%rowtype;
begin
 if tg_op='UPDATE' then
   if (new.cash_portion_idr,new.split_actor) is distinct from (old.cash_portion_idr,old.split_actor)
    or (old.cash_portion_idr>0 and (new.tenant_id,new.order_id,new.amount_idr,new.provider_reference)
     is distinct from (old.tenant_id,old.order_id,old.amount_idr,old.provider_reference))
    then raise exception 'IMMUTABLE_TENDER'; end if;
   return new;
 end if;
 if new.cash_portion_idr=0 then return new; end if;
 select * into sale from public.orders where tenant_id=new.tenant_id and id=new.order_id for update;
 if not found or sale.source is distinct from 'pos' or sale.paid_at is not null or sale.status in ('completed','cancelled')
  or sale.total_idr<>new.amount_idr+new.cash_portion_idr or new.status is distinct from 'created'
  or new.metadata->>'desktop_qris' is distinct from 'true' or new.metadata->>'app_branch_id' is distinct from sale.branch_id::text
  or new.metadata->>'app_tenant_id' is distinct from sale.tenant_id::text
  or not exists(select from public.tenant_memberships where tenant_id=new.tenant_id and user_id=new.split_actor and is_active and role='cashier')
  or exists(select from public.staff_profiles where tenant_id=new.tenant_id and user_id=new.split_actor and (not is_active or (branch_id is not null and branch_id is distinct from sale.branch_id)))
 then raise exception 'INVALID_SPLIT'; end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(new.split_actor,new.tenant_id,'payment.split_reserved','order',new.order_id,jsonb_build_object('cash',new.cash_portion_idr,'qris',new.amount_idr));
 return new;
end $$;
revoke all on function public.guard_split_tender() from public,anon,authenticated;
create trigger guard_split_tender before insert or update on public.payments for each row execute function public.guard_split_tender();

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
    if v_payment.cash_portion_idr>0 and (
       p_provider is distinct from 'binderpay' or p_payment_method is distinct from 'qris'
       or v_payment.provider_reference is null or v_payment.provider_reference is distinct from p_provider_reference
       or v_payment.metadata->>'environment' is distinct from 'production'
       or v_payment.status not in ('awaiting_customer','processing','under_review')
       or coalesce((v_payment.metadata#>>'{qris,provider_amount_idr}')::bigint,0)<v_payment.amount_idr
       or (p_metadata->>'paid_amount_idr')::bigint is distinct from (v_payment.metadata#>>'{qris,provider_amount_idr}')::bigint
     ) then raise exception 'INVALID_SPLIT_CONFIRMATION'; end if;
    if v_payment.amount_idr + v_payment.cash_portion_idr <> v_order.total_idr then raise exception 'AMOUNT_MISMATCH'; end if;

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
    if exists(select from public.payments where tenant_id=p_tenant_id and order_id=p_order_id and cash_portion_idr>0 and status not in ('expired','failed','cancelled')) then raise exception 'QRIS_ACTIVE'; end if;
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

create or replace function public.qris_monitor_read(p_viewer text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('store',m.store_name,'platform',m.platform,'purpose',scope.purpose) ||
 case
 when m.pulse_at<now()-interval '15 seconds' then jsonb_build_object('state','offline')
 when m.payment_id is null then jsonb_build_object('state','idle')
 when p.status='paid' and o.paid_at is not null and p.metadata->>'environment'='production'
  and o.status <> 'cancelled' then jsonb_build_object('state','paid')
 when p.status='awaiting_customer' and o.paid_at is null and o.status not in ('completed','cancelled')
  and p.metadata->>'environment' in ('sandbox','production')
  and (p.metadata#>>'{qris,expires_at}')::timestamptz>now()
  and (p.metadata#>>'{qris,provider_amount_idr}')::bigint>=p.amount_idr
 then jsonb_build_object('state','qris','sandbox',p.metadata->>'environment'='sandbox',
  'content',p.metadata#>>'{qris,content}','expires',p.metadata#>>'{qris,expires_at}',
  'amount',(p.metadata#>>'{qris,provider_amount_idr}')::bigint)
 else jsonb_build_object('state','review') end
 from public.qris_live_monitors m
 join public.qris_monitors scope on scope.id=m.id and scope.tenant_id=m.tenant_id
 left join public.payments p on p.id=m.payment_id and p.tenant_id=m.tenant_id
   and p.provider='binderpay' and p.payment_method='qris' and p.metadata->>'desktop_qris'='true'
 left join public.orders o on o.id=p.order_id and o.tenant_id=m.tenant_id and o.branch_id=m.branch_id and p.amount_idr+p.cash_portion_idr=o.total_idr
 where m.viewer_hash=p_viewer
 and (scope.purpose='qris' or exists(select from public.queue_demo d where d.tenant_id=m.tenant_id and d.enabled))
$$;

revoke all on function public.settle_order_payment(uuid,uuid,uuid,text,text,text,text,uuid,jsonb),public.qris_monitor_read(text) from public,anon,authenticated;
grant execute on function public.settle_order_payment(uuid,uuid,uuid,text,text,text,text,uuid,jsonb),public.qris_monitor_read(text) to service_role;
commit;

