-- Tenant admins may edit storefront fields only. Platform-controlled tenant
-- columns (status, owner, slug) remain service-role only.
revoke update on public.tenants from authenticated;
grant update (name, description, ordering_enabled, updated_at) on public.tenants to authenticated;

-- Prevent direct API calls from removing or demoting the final active admin.
create or replace function public.prevent_last_tenant_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.tenants where id = old.tenant_id) then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if old.role <> 'tenant_admin' or old.is_active = false then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.role = 'tenant_admin' and new.is_active then
    return new;
  end if;

  if exists (
    select 1
    from public.tenant_memberships
    where tenant_id = old.tenant_id
      and id <> old.id
      and role = 'tenant_admin'
      and is_active = true
  ) then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  raise exception 'LAST_TENANT_ADMIN';
end;
$$;

drop trigger if exists prevent_last_tenant_admin_change on public.tenant_memberships;
create trigger prevent_last_tenant_admin_change
before update or delete on public.tenant_memberships
for each row execute function public.prevent_last_tenant_admin_change();
