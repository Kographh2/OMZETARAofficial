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
  v_status public.order_status;
  v_allowed boolean := false;
begin
  if p_status not in ('accepted', 'preparing', 'ready', 'completed', 'cancelled') then
    raise exception 'INVALID_STATUS';
  end if;
  if p_actor_role not in ('tenant_admin', 'cashier') then raise exception 'INVALID_ROLE'; end if;
  if not exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = p_tenant_id and tm.user_id = p_actor_user_id
      and tm.is_active and tm.role = p_actor_role::public.tenant_role
  ) then raise exception 'ACTOR_NOT_MEMBER'; end if;

  v_status := p_status::public.order_status;

  select * into v_order
  from public.orders
  where id = p_order_id and tenant_id = p_tenant_id
  for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  v_allowed := case v_order.status
    when 'pending' then v_status in ('accepted', 'cancelled')
    when 'accepted' then v_status in ('preparing', 'cancelled')
    when 'preparing' then v_status in ('ready', 'cancelled')
    when 'ready' then v_status in ('completed', 'cancelled')
    else false
  end;
  if not v_allowed then raise exception 'INVALID_TRANSITION'; end if;
  if v_status = 'cancelled' and p_actor_role = 'cashier' and v_order.status <> 'pending' then
    raise exception 'CASHIER_CANNOT_CANCEL';
  end if;

  update public.orders
  set status = v_status,
      cancelled_reason = case when v_status = 'cancelled' then nullif(trim(coalesce(p_note, '')), '') else cancelled_reason end
  where id = p_order_id;

  insert into public.order_status_events (tenant_id, order_id, from_status, to_status, actor_user_id, note)
  values (p_tenant_id, p_order_id, v_order.status, v_status, p_actor_user_id, nullif(trim(coalesce(p_note, '')), ''));

  insert into public.audit_logs (actor_user_id, tenant_id, action, target_type, target_id, reason, metadata_redacted)
  values (p_actor_user_id, p_tenant_id, 'order.status_changed', 'order', p_order_id::text,
    nullif(trim(coalesce(p_note, '')), ''),
    jsonb_build_object('from', v_order.status::text, 'to', v_status::text));

  return v_status::text;
end;
$$;

revoke all on function public.transition_order_status(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.transition_order_status(uuid, uuid, uuid, text, text, text) to service_role;
