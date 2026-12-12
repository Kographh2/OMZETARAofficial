-- OMZETARA: in-app broadcasts and tenant withdrawal requests.
-- Additive migration. Review in staging before production.
-- Withdrawal payouts are recorded manually by a platform super admin; this
-- migration does not connect to any bank or payout provider.

-- ---------------------------------------------------------------------------
-- 1. Broadcasts (platform -> tenant admins, tenant admin -> own staff)
-- ---------------------------------------------------------------------------
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('platform', 'tenant')),
  tenant_id uuid references public.tenants(id) on delete cascade,
  audience text not null check (audience in ('tenant_admins', 'all_staff')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text not null check (char_length(btrim(body)) between 3 and 2000),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  constraint broadcasts_scope_target_check check (
    (scope = 'platform' and audience = 'tenant_admins')
    or (scope = 'tenant' and tenant_id is not null and audience = 'all_staff')
  )
);

create index if not exists broadcasts_tenant_created_idx
  on public.broadcasts (tenant_id, created_at desc);

create index if not exists broadcasts_platform_created_idx
  on public.broadcasts (created_at desc)
  where scope = 'platform';

create table if not exists public.broadcast_reads (
  broadcast_id uuid not null references public.broadcasts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (broadcast_id, user_id)
);

alter table public.broadcasts enable row level security;
alter table public.broadcast_reads enable row level security;

create or replace function public.is_any_tenant_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenant_memberships tm
    where tm.user_id = auth.uid()
      and tm.role = 'tenant_admin'
      and tm.is_active = true
  );
$$;

drop policy if exists "broadcasts readable by audience" on public.broadcasts;
create policy "broadcasts readable by audience"
on public.broadcasts for select
using (
  public.is_platform_super_admin()
  or (
    scope = 'platform'
    and audience = 'tenant_admins'
    and public.is_any_tenant_admin()
    and (tenant_id is null or public.is_tenant_member(tenant_id))
  )
  or (
    scope = 'tenant'
    and tenant_id is not null
    and public.is_tenant_member(tenant_id)
  )
);

drop policy if exists "broadcast reads are personal" on public.broadcast_reads;
create policy "broadcast reads are personal"
on public.broadcast_reads for select
using (user_id = auth.uid() or public.is_platform_super_admin());

drop policy if exists "users record own broadcast reads" on public.broadcast_reads;
create policy "users record own broadcast reads"
on public.broadcast_reads for insert
with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. Withdrawals
-- ---------------------------------------------------------------------------
create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  requested_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  amount_idr bigint not null check (amount_idr >= 50000),
  bank_name text not null check (char_length(btrim(bank_name)) between 2 and 60),
  bank_account_number text not null check (bank_account_number ~ '^[0-9]{4,32}$'),
  bank_account_holder text not null check (char_length(btrim(bank_account_holder)) between 2 and 80),
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'processing', 'paid', 'rejected', 'cancelled')),
  requested_at timestamptz not null default now(),
  due_date date not null,
  reviewed_at timestamptz,
  paid_at timestamptz,
  payout_reference text,
  review_note text,
  idempotency_key text,
  updated_at timestamptz not null default now()
);

create unique index if not exists withdrawals_idempotency_uidx
  on public.withdrawals (tenant_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists withdrawals_tenant_created_idx
  on public.withdrawals (tenant_id, requested_at desc);

create index if not exists withdrawals_status_due_idx
  on public.withdrawals (status, due_date);

alter table public.withdrawals enable row level security;

drop policy if exists "tenant admins read own withdrawals" on public.withdrawals;
create policy "tenant admins read own withdrawals"
on public.withdrawals for select
using (
  public.is_platform_super_admin()
  or (tenant_id is not null and public.is_tenant_admin(tenant_id))
);

-- Ledger balance follows the manual finance book. Reversals subtract an
-- original income and add back an original expense.
create or replace function public.tenant_ledger_balance(p_tenant_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(
    case
      when e.entry_type = 'income' then e.amount_idr
      when e.entry_type = 'expense' then -e.amount_idr
      when e.entry_type = 'reversal' then
        case when coalesce(o.entry_type, 'expense') = 'income'
          then -e.amount_idr
          else e.amount_idr
        end
      else 0
    end
  ), 0)::bigint
  from public.tenant_finance_entries e
  left join public.tenant_finance_entries o
    on o.id = e.reference_id and o.tenant_id = e.tenant_id
  where e.tenant_id = p_tenant_id;
$$;

create or replace function public.request_withdrawal(
  p_tenant_id uuid,
  p_actor_user_id uuid,
  p_amount_idr bigint,
  p_bank_name text,
  p_account_number text,
  p_account_holder text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant public.tenants%rowtype;
  v_existing public.withdrawals%rowtype;
  v_withdrawal public.withdrawals%rowtype;
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_balance bigint;
  v_reserved bigint;
  v_due_date date;
begin
  if p_actor_user_id is null or not exists (
    select 1 from public.tenant_memberships tm
    where tm.tenant_id = p_tenant_id
      and tm.user_id = p_actor_user_id
      and tm.role = 'tenant_admin'
      and tm.is_active = true
  ) then
    raise exception 'ACTOR_NOT_ADMIN';
  end if;
  if v_key is null then raise exception 'IDEMPOTENCY_REQUIRED'; end if;
  if p_amount_idr is null or p_amount_idr < 50000 then
    raise exception 'MIN_WITHDRAWAL';
  end if;
  if p_amount_idr > 1000000000 then raise exception 'INVALID_AMOUNT'; end if;
  if btrim(coalesce(p_bank_name, '')) = '' then raise exception 'BANK_REQUIRED'; end if;
  if btrim(coalesce(p_account_holder, '')) = '' then raise exception 'ACCOUNT_HOLDER_REQUIRED'; end if;
  if coalesce(p_account_number, '') !~ '^[0-9]{4,32}$' then
    raise exception 'INVALID_ACCOUNT_NUMBER';
  end if;

  -- Serialize requests per tenant so concurrent requests cannot reserve the
  -- same balance twice.
  select * into v_tenant from public.tenants where id = p_tenant_id for update;
  if not found then raise exception 'TENANT_NOT_FOUND'; end if;
  if v_tenant.status in ('suspended', 'blocked', 'closed', 'read_only') then
    raise exception 'TENANT_NOT_WRITABLE';
  end if;

  select * into v_existing
  from public.withdrawals
  where tenant_id = p_tenant_id and idempotency_key = v_key;
  if found then
    return jsonb_build_object(
      'id', v_existing.id,
      'status', v_existing.status,
      'amount_idr', v_existing.amount_idr,
      'due_date', v_existing.due_date,
      'replayed', true
    );
  end if;

  v_balance := public.tenant_ledger_balance(p_tenant_id);
  select coalesce(sum(amount_idr), 0) into v_reserved
  from public.withdrawals
  where tenant_id = p_tenant_id
    and status in ('requested', 'approved', 'processing');

  if p_amount_idr > greatest(0, v_balance - v_reserved) then
    raise exception 'INSUFFICIENT_BALANCE';
  end if;

  -- H+1 business day in Asia/Jakarta. Saturday and Sunday are skipped; public
  -- holidays are not modelled and must be handled operationally.
  v_due_date := (now() at time zone 'Asia/Jakarta')::date + 1;
  while extract(isodow from v_due_date) >= 6 loop
    v_due_date := v_due_date + 1;
  end loop;

  insert into public.withdrawals (
    tenant_id, requested_by, amount_idr, bank_name, bank_account_number,
    bank_account_holder, status, due_date, idempotency_key
  ) values (
    p_tenant_id, p_actor_user_id, p_amount_idr, btrim(p_bank_name),
    p_account_number, btrim(p_account_holder), 'requested', v_due_date, v_key
  )
  returning * into v_withdrawal;

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, metadata_redacted
  ) values (
    p_actor_user_id, p_tenant_id, 'withdrawal.requested', 'withdrawal',
    v_withdrawal.id::text,
    jsonb_build_object(
      'amount_idr', p_amount_idr,
      'due_date', v_due_date,
      'bank_name', btrim(p_bank_name)
    )
  );

  return jsonb_build_object(
    'id', v_withdrawal.id,
    'status', v_withdrawal.status,
    'amount_idr', v_withdrawal.amount_idr,
    'due_date', v_withdrawal.due_date,
    'replayed', false
  );
end;
$$;

create or replace function public.review_withdrawal(
  p_withdrawal_id uuid,
  p_actor_user_id uuid,
  p_action text,
  p_note text default null,
  p_payout_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_withdrawal public.withdrawals%rowtype;
  v_next text;
begin
  if p_actor_user_id is null or not exists (
    select 1 from public.platform_admins pa where pa.user_id = p_actor_user_id
  ) then
    raise exception 'ACTOR_NOT_PLATFORM_ADMIN';
  end if;
  if p_action not in ('approve', 'reject', 'processing', 'paid') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into v_withdrawal from public.withdrawals where id = p_withdrawal_id for update;
  if not found then raise exception 'WITHDRAWAL_NOT_FOUND'; end if;

  if p_action = 'approve' then
    if v_withdrawal.status <> 'requested' then raise exception 'INVALID_STATUS'; end if;
    v_next := 'approved';
  elsif p_action = 'reject' then
    if v_withdrawal.status not in ('requested', 'approved', 'processing') then
      raise exception 'INVALID_STATUS';
    end if;
    if p_note is null or length(btrim(p_note)) < 3 then raise exception 'REASON_REQUIRED'; end if;
    v_next := 'rejected';
  elsif p_action = 'processing' then
    if v_withdrawal.status <> 'approved' then raise exception 'INVALID_STATUS'; end if;
    v_next := 'processing';
  else
    if v_withdrawal.status not in ('approved', 'processing') then raise exception 'INVALID_STATUS'; end if;
    v_next := 'paid';
  end if;

  update public.withdrawals
  set status = v_next,
      reviewed_by = p_actor_user_id,
      reviewed_at = coalesce(reviewed_at, now()),
      review_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), review_note),
      payout_reference = coalesce(nullif(btrim(coalesce(p_payout_reference, '')), ''), payout_reference),
      paid_at = case when v_next = 'paid' then now() else paid_at end,
      updated_at = now()
  where id = p_withdrawal_id
  returning * into v_withdrawal;

  if v_next = 'paid' then
    insert into public.tenant_finance_entries (
      tenant_id, entry_type, category, amount_idr, description,
      reference_type, reference_id, idempotency_key, created_by
    ) values (
      v_withdrawal.tenant_id, 'expense', 'Penarikan dana', v_withdrawal.amount_idr,
      'Penarikan dana ke ' || v_withdrawal.bank_name || ' ' || v_withdrawal.bank_account_number,
      'withdrawal', v_withdrawal.id, 'withdrawal:' || v_withdrawal.id::text, p_actor_user_id
    ) on conflict (tenant_id, idempotency_key) do nothing;
  end if;

  insert into public.audit_logs (
    actor_user_id, tenant_id, action, target_type, target_id, reason, metadata_redacted
  ) values (
    p_actor_user_id, v_withdrawal.tenant_id,
    'withdrawal.' || v_next, 'withdrawal', v_withdrawal.id::text,
    nullif(btrim(coalesce(p_note, '')), ''),
    jsonb_build_object(
      'amount_idr', v_withdrawal.amount_idr,
      'status', v_next,
      'payout_reference', nullif(btrim(coalesce(p_payout_reference, '')), '')
    )
  );

  return jsonb_build_object(
    'id', v_withdrawal.id,
    'status', v_withdrawal.status,
    'amount_idr', v_withdrawal.amount_idr,
    'due_date', v_withdrawal.due_date,
    'paid_at', v_withdrawal.paid_at
  );
end;
$$;

revoke all on function public.is_any_tenant_admin() from public, anon;
grant execute on function public.is_any_tenant_admin() to authenticated, service_role;
revoke all on function public.tenant_ledger_balance(uuid) from public, anon, authenticated;
revoke all on function public.request_withdrawal(uuid, uuid, bigint, text, text, text, text) from public, anon, authenticated;
revoke all on function public.review_withdrawal(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.tenant_ledger_balance(uuid) to service_role;
grant execute on function public.request_withdrawal(uuid, uuid, bigint, text, text, text, text) to service_role;
grant execute on function public.review_withdrawal(uuid, uuid, text, text, text) to service_role;

comment on table public.broadcasts is
  'In-app notices. Platform notices target tenant admins; tenant notices target every active member of that tenant.';
comment on table public.withdrawals is
  'Manual tenant withdrawal requests. Minimum Rp50.000 and H+1 business-day target. No automatic bank transfer is performed.';
comment on function public.tenant_ledger_balance(uuid) is
  'Net manual finance ledger for a tenant, before subtracting pending withdrawals.';
