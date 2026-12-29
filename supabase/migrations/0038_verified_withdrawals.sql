begin;
-- Only the primary merchant is paid through this account. Direct projects settle separately.
create index if not exists payment_event_reference on public.payment_webhook_events(provider,provider_reference) where processing_status='processed';
create view public.verified_digital_orders as
 select o.tenant_id,o.id, p.amount_idr, o.platform_fee_idr,
 case when p.payment_method='va' then greatest(0,x.amount+x.fee-x.expected)
 else greatest(0,p.amount_idr+(p.metadata#>>'{qris,fee_amount_idr}')::bigint-(p.metadata#>>'{qris,provider_amount_idr}')::bigint) end as fee
 from public.orders o
 join public.merchant_channels m on m.tenant_id=o.tenant_id and m.use_main
 join public.payments p on p.tenant_id=o.tenant_id and p.order_id=o.id
 left join public.billing_orders x on x.tenant_id=p.tenant_id and x.order_id=o.id and p.provider_reference='OMV'||x.id::text and p.payment_method='va'
 where o.paid_at is not null and o.refunded_at is null and o.status<>'cancelled'
 and p.provider='binderpay' and p.status='paid' and p.paid_at is not null and p.amount_idr>0
 and p.amount_idr+p.cash_portion_idr=o.total_idr
 and not exists(select from public.payments d where d.tenant_id=o.tenant_id and d.order_id=o.id and d.id<>p.id and d.status in ('paid','refunded') and d.payment_method in ('qris','va'))
 and ((p.payment_method='va' and x.live and x.state='paid' and x.paid_at is not null and x.amount=p.amount_idr
 and x.fee>=0 and x.expected between x.amount and x.amount+x.fee and p.cash_portion_idr=0
 and x.expected::text=p.metadata->>'paid_amount_idr' and exists(select from public.billing_events e where e.invoice=x.id and e.partner=x.partner))
 or (p.payment_method='qris' and p.metadata->>'environment'='production'
 and p.metadata#>>'{qris,fee_amount_idr}' ~ '^[0-9]{1,15}$'
 and p.metadata#>>'{qris,provider_amount_idr}' ~ '^[0-9]{1,15}$'
 and p.metadata#>>'{qris,provider_amount_idr}'=p.metadata->>'paid_amount_idr'
 and exists(select from public.payment_webhook_events e where e.provider='binderpay'
 and e.provider_reference=p.provider_reference and e.provider_event_id=p.metadata->>'event_id'
 and e.processing_status='processed' and e.redacted_payload->>'result' in ('PAID','ALREADY_PAID')
 and e.redacted_payload->>'amount_idr'=p.metadata->>'paid_amount_idr')))
;
revoke all on public.verified_digital_orders from public,anon,authenticated,service_role;
create or replace function public.tenant_ledger_balance(p_tenant_id uuid)
returns bigint language sql stable security definer set search_path='' as $$
 select (coalesce(sum(greatest(0,amount_idr-coalesce(platform_fee_idr,0)-fee)),0)
 - (select coalesce(sum(amount_idr),0) from public.withdrawals where tenant_id=p_tenant_id and status='paid'))::bigint from public.verified_digital_orders where tenant_id=p_tenant_id
$$;
revoke all on function public.tenant_ledger_balance(uuid) from public,anon,authenticated;
create function public.enforce_payout_funds() returns trigger language plpgsql security definer set search_path='' as $$
declare reserved bigint;
begin
 if tg_op='UPDATE' and (old.tenant_id<>new.tenant_id or old.amount_idr<>new.amount_idr) then raise exception 'IMMUTABLE_WITHDRAWAL';end if;
 if new.status not in ('requested','approved','processing','paid') then return new;end if;
 perform 1 from public.tenants where id=new.tenant_id for update;
 select coalesce(sum(amount_idr),0) into reserved from public.withdrawals
 where tenant_id=new.tenant_id and id<>new.id and status in ('requested','approved','processing');
 if new.amount_idr<50000 or public.tenant_ledger_balance(new.tenant_id)<reserved+new.amount_idr then raise exception 'INSUFFICIENT_BALANCE';end if;
 return new;
end $$;
revoke all on function public.enforce_payout_funds() from public,anon,authenticated;
create trigger verify_payout before insert or update of status,tenant_id,amount_idr on public.withdrawals for each row execute function public.enforce_payout_funds();
comment on function public.tenant_ledger_balance(uuid) is 'Verified primary merchant QRIS and VA net of fees and previous payouts, before open reservations.';
create view public.verified_platform_income as
 select f.id,f.entry_type,f.category,f.description,f.amount_idr,f.created_at,c.net,c.proof
 from public.platform_finance_entries f left join public.platform_cleared c on c.entry_id=f.id
 where f.entry_type='income' and (
 (f.category='order_fee' and f.reference_type='order' and exists(
 select from public.verified_digital_orders d where d.id=f.reference_id and d.platform_fee_idr=f.amount_idr and d.amount_idr>=d.fee+d.platform_fee_idr))
 or (f.category='license' and f.reference_type='license' and exists(
 select from public.licenses l join public.billing_orders x on x.id::text=l.payment_reference and x.tenant_id=l.tenant_id
 where l.id=f.reference_id and x.state='paid' and x.live and x.amount=f.amount_idr and x.plan_id=l.plan_id
 and exists(select from public.billing_events e where e.invoice=x.id and e.partner=x.partner))));
revoke all on public.verified_platform_income from public,anon,authenticated;
grant select on public.verified_platform_income to service_role;
create function public.guard_platform_funds() returns trigger language plpgsql security definer set search_path='' as $$
declare cleared bigint; used bigint;
begin
 if tg_table_name='platform_cleared' then
   if not exists(select from public.verified_platform_income where id=new.entry_id) then raise exception 'NOT_CLEARABLE';end if;
 elsif new.state<>'cancelled' then
   select coalesce(sum(net),0) into cleared from public.verified_platform_income;
   select coalesce(sum(amount),0) into used from public.platform_cashouts where state<>'cancelled' and id<>new.id;
   if used+new.amount>cleared then raise exception 'INSUFFICIENT';end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_platform_funds() from public,anon,authenticated;
create trigger platform_verify_credit before insert on public.platform_cleared for each row execute function public.guard_platform_funds();
create trigger platform_verify_send before insert or update of state on public.platform_cashouts for each row execute function public.guard_platform_funds();
create or replace function public.platform_balance(a uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 return jsonb_build_object('licenses',coalesce((select sum(amount_idr) from public.verified_platform_income where entry_type='income' and category='license'),0),
 'fees',coalesce((select sum(amount_idr) from public.verified_platform_income where entry_type='income' and category='order_fee'),0),
 'cleared',coalesce((select sum(net) from public.verified_platform_income),0),
 'reserved',coalesce((select sum(amount) from public.platform_cashouts where state='reserved'),0),
 'sent',coalesce((select sum(amount) from public.platform_cashouts where state='sent'),0));
end $$;
create view public.withdrawal_coverage as
 select tenant_id,public.tenant_ledger_balance(tenant_id) as balance,sum(amount_idr) as reserved
 from public.withdrawals where status in ('requested','approved','processing') group by tenant_id;
revoke all on public.withdrawal_coverage from public,anon,authenticated;
grant select on public.withdrawal_coverage to service_role;
commit;
