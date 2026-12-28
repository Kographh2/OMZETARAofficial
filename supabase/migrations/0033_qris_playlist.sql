begin;
create or replace function public.qris_monitor_read(p_viewer text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('store',m.store_name,'platform',m.platform,'purpose',scope.purpose) ||
 case when d.tenant_id is not null and m.pulse_at>=now()-interval '15 seconds'
 then jsonb_build_object('playlist',d.playlist,'promo',d.promo) else '{}'::jsonb end ||
 case
 when m.pulse_at<now()-interval '15 seconds' then jsonb_build_object('state','offline')
 when m.payment_id is null then jsonb_build_object('state','idle')
 when p.status='paid' and o.paid_at is not null and p.metadata->>'environment'='production'
  and o.status <> 'cancelled' then jsonb_build_object('state','paid')
 when scope.purpose='qris' and p.status='awaiting_customer' and o.paid_at is null and o.status not in ('completed','cancelled')
  and p.metadata->>'environment' in ('sandbox','production')
  and (p.metadata#>>'{qris,expires_at}')::timestamptz>now()
  and (p.metadata#>>'{qris,provider_amount_idr}')::bigint>=p.amount_idr
 then jsonb_build_object('state','qris','sandbox',p.metadata->>'environment'='sandbox',
  'content',p.metadata#>>'{qris,content}','expires',p.metadata#>>'{qris,expires_at}',
  'lines',(select jsonb_agg(jsonb_build_object(
    'name',i.product_name_snapshot,'count',i.quantity,'amount',i.line_total_idr
   ) order by i.id) from public.order_items i where i.tenant_id=m.tenant_id and i.order_id=o.id),
  'total',o.total_idr,'cash',p.cash_portion_idr,
  'amount',(p.metadata#>>'{qris,provider_amount_idr}')::bigint)
 else jsonb_build_object('state','review') end
 from public.qris_live_monitors m
 join public.qris_monitors scope on scope.id=m.id and scope.tenant_id=m.tenant_id
 left join public.queue_demo d on scope.purpose='qris' and d.tenant_id=m.tenant_id and d.enabled
 left join public.payments p on p.id=m.payment_id and p.tenant_id=m.tenant_id
   and p.provider='binderpay' and p.payment_method='qris' and p.metadata->>'desktop_qris'='true'
 left join public.orders o on o.id=p.order_id and o.tenant_id=m.tenant_id and o.branch_id=m.branch_id and p.amount_idr+p.cash_portion_idr=o.total_idr
 where m.viewer_hash=p_viewer
 and (scope.purpose='qris' or exists(select from public.queue_demo d where d.tenant_id=m.tenant_id and d.enabled))
$$;
revoke all on function public.qris_monitor_read(text) from public,anon,authenticated;
grant execute on function public.qris_monitor_read(text) to service_role;
commit;
