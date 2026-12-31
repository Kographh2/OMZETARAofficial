create table public.shop_avatars (
 account_id uuid primary key references public.shop_accounts(id) on delete cascade,
 image text not null check(length(image) between 1 and 196608 and image ~ '^[A-Za-z0-9+/]+=*$')
);
alter table public.shop_avatars enable row level security;
revoke all on public.shop_avatars from public,anon,authenticated;
grant select,insert,update,delete on public.shop_avatars to service_role;

-- Shop credit has no direct API grants. Only the authenticated server actor is used.
create function public.shop_credit_history(account uuid)
returns table(tenant_id uuid, amount bigint, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.tenant_id,c.amount,c.created_at from public.shop_credit c
  join public.shop_accounts a on a.id=c.buyer
  where c.buyer=account and not a.blocked
  order by c.created_at desc limit 50
$$;
revoke all on function public.shop_credit_history(uuid) from public,anon,authenticated;
grant execute on function public.shop_credit_history(uuid) to service_role;
