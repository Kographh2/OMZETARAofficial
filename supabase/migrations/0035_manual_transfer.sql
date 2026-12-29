begin;
alter table public.withdrawals add column proof_available boolean not null default false;
create table public.transfer_receipts(
 withdrawal_id uuid primary key references public.withdrawals(id),
 tenant_id uuid not null references public.tenants(id),
 bank_ref text not null unique,
 image bytea not null check(octet_length(image) between 32 and 1572864),
 uploaded_by uuid not null references public.profiles(id),
 uploaded_at timestamptz not null default now()
);
alter table public.transfer_receipts enable row level security;
revoke all on public.transfer_receipts from public,anon,authenticated,service_role;

-- Preserve the existing ledger and audit transaction behind a stricter entry point.
alter function public.review_withdrawal(uuid,uuid,text,text,text) rename to apply_withdrawal_review;
revoke all on function public.apply_withdrawal_review(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;

create function public.review_withdrawal(p_withdrawal_id uuid,p_actor_user_id uuid,p_action text,
 p_note text default null,p_payout_reference text default null,p_receipt text default null,p_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w public.withdrawals; result jsonb; ref text; img bytea;
begin
 if not exists(select from public.platform_admins where user_id=p_actor_user_id and role='platform_super_admin')
 then raise exception 'ACTOR_NOT_PLATFORM_ADMIN';end if;
 if p_action is null or p_action not in ('approve','processing','reject','paid') then raise exception 'INVALID_STATUS';end if;
 select * into w from public.withdrawals where id=p_withdrawal_id for update;
 if not found then raise exception 'WITHDRAWAL_NOT_FOUND';end if;
 perform 1 from public.tenants where id=w.tenant_id for update;
 if p_action='processing' and public.tenant_ledger_balance(w.tenant_id) <
 (select sum(amount_idr) from public.withdrawals where tenant_id=w.tenant_id and status in ('requested','approved','processing'))
 then raise exception 'INSUFFICIENT_BALANCE';end if;
 if p_action='reject' and w.status='processing' and p_confirmed is not true then raise exception 'CHECK_BANK';end if;
 if p_action='paid' then
  if w.status<>'processing' then raise exception 'INVALID_STATUS';end if;
  if p_confirmed is not true then raise exception 'CHECK_BANK';end if;
  ref:=upper(btrim(p_payout_reference));
  if ref is null or ref !~ '^[A-Z0-9][A-Z0-9./_-]{3,119}$' then raise exception 'INVALID_REFERENCE';end if;
  if exists(select from public.withdrawals where status='paid' and upper(btrim(payout_reference))=ref)
  then raise exception 'DUPLICATE_REFERENCE';end if;
  img:=decode(p_receipt,'base64');
  if img is null or substr(img,1,3)<>decode('ffd8ff','hex') then raise exception 'INVALID_PROOF';end if;
  insert into public.transfer_receipts(withdrawal_id,tenant_id,bank_ref,image,uploaded_by)
  values(w.id,w.tenant_id,ref,img,p_actor_user_id);
  update public.withdrawals set proof_available=true where id=w.id;
 end if;
 result:=public.apply_withdrawal_review(w.id,p_actor_user_id,p_action,p_note,ref);
 return result;
end $$;

create function public.transfer_receipt(i uuid,a uuid,t uuid) returns text language sql stable security definer set search_path='' as $$
 select encode(r.image,'base64') from public.transfer_receipts r join public.withdrawals w on w.id=r.withdrawal_id and w.tenant_id=r.tenant_id
 where w.id=i and w.status='paid' and (
 (t is null and exists(select from public.platform_admins where user_id=a and role='platform_super_admin'))
 or (r.tenant_id=t and exists(select from public.tenant_memberships where tenant_id=t and user_id=a and is_active and role='tenant_admin')))
$$;
create function public.withdrawal_totals(t uuid,a uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('balance',public.tenant_ledger_balance(t),'reserved',
 (select coalesce(sum(amount_idr),0) from public.withdrawals where tenant_id=t and status in ('requested','approved','processing')))
 where exists(select from public.tenant_memberships where tenant_id=t and user_id=a and is_active and role='tenant_admin')
$$;
revoke all on function public.review_withdrawal(uuid,uuid,text,text,text,text,boolean),public.transfer_receipt(uuid,uuid,uuid),public.withdrawal_totals(uuid,uuid) from public,anon,authenticated;
grant execute on function public.review_withdrawal(uuid,uuid,text,text,text,text,boolean),public.transfer_receipt(uuid,uuid,uuid),public.withdrawal_totals(uuid,uuid) to service_role;
commit;
