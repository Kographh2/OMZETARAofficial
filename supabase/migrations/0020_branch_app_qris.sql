-- Application access only. No payment credentials are stored here.
create table public.pos_qris_owner (
  singleton boolean primary key default true check (singleton),
  tenant_id uuid not null unique references public.tenants(id) on delete restrict
);
create table public.pos_branch_qris (
  branch_id uuid primary key references public.branches(id) on delete cascade,
  tenant_id uuid not null references public.pos_qris_owner(tenant_id),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.pos_qris_owner enable row level security;
alter table public.pos_branch_qris enable row level security;
revoke all on public.pos_qris_owner,public.pos_branch_qris from public,anon,authenticated,service_role;
grant select on public.pos_qris_owner,public.pos_branch_qris to service_role;
grant select on public.pos_branch_qris to authenticated;
create policy branch_qris_admin_read on public.pos_branch_qris for select to authenticated
 using (exists(select from public.tenant_memberships m where m.user_id=auth.uid()
   and m.tenant_id=pos_branch_qris.tenant_id and m.is_active and m.role='tenant_admin'));

-- Only the server supplies actor and the optional pre-existing deployment binding.
create function public.set_branch_app_qris(p_actor uuid,p_tenant uuid,p_branch uuid,
 p_enabled boolean,p_platform boolean,p_bound uuid)
returns void language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 if p_platform is true then
   if not exists(select from public.platform_admins where user_id=p_actor)
     then raise exception 'FORBIDDEN'; end if;
 elsif not exists(select from public.tenant_memberships where user_id=p_actor
    and tenant_id=p_tenant and role='tenant_admin' and is_active)
   then raise exception 'FORBIDDEN';
 end if;
 if not exists(select from public.branches where id=p_branch and tenant_id=p_tenant
    and (not p_enabled or is_active)) then raise exception 'INVALID_BRANCH'; end if;
 if p_enabled and not exists(select from public.pos_activation_targets
    where tenant_id=p_tenant and branch_id=p_branch)
   then raise exception 'INACTIVE_BRANCH'; end if;
 if p_bound is not null and p_bound<>p_tenant then raise exception 'OWNER_MISMATCH'; end if;
 if p_enabled and (p_platform is true or p_bound=p_tenant) then
   insert into public.pos_qris_owner(tenant_id) values(p_tenant) on conflict(singleton) do nothing;
 end if;
 select tenant_id into owner_id from public.pos_qris_owner where singleton;
 if owner_id is distinct from p_tenant then raise exception 'OWNER_MISMATCH'; end if;
 insert into public.pos_branch_qris(tenant_id,branch_id,enabled) values(p_tenant,p_branch,p_enabled)
 on conflict(branch_id) do update set enabled=excluded.enabled,updated_at=now()
 where pos_branch_qris.tenant_id=p_tenant;
 if not found then raise exception 'INVALID_BRANCH'; end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
 values(p_actor,p_tenant,case when p_enabled then 'app_qris.enabled' else 'app_qris.disabled' end,
   'branch',p_branch::text);
end $$;
revoke all on function public.set_branch_app_qris(uuid,uuid,uuid,boolean,boolean,uuid) from public,anon,authenticated;
grant execute on function public.set_branch_app_qris(uuid,uuid,uuid,boolean,boolean,uuid) to service_role;
