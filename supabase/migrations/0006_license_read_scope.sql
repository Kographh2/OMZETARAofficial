-- License billing references and amounts are tenant-admin data, not cashier data.
drop policy if exists "licenses member read" on public.licenses;
drop policy if exists "licenses admin read" on public.licenses;
create policy "licenses admin read" on public.licenses for select
using (public.is_tenant_admin(tenant_id) or public.is_platform_super_admin());
