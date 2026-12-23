create table public.pos_installations (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants on delete cascade,
 branch_id uuid not null references public.branches on delete cascade,
 admin_id uuid not null references public.profiles on delete cascade,
 issued_by uuid not null references public.profiles,
 platform text not null check (platform in ('desktop','tablet')),
 manager text,
 invitation_hash text unique,
 pin_hash text unique,
 token_hash text unique,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 connected_at timestamptz,
 revoked_at timestamptz,
 check (num_nonnulls(invitation_hash,pin_hash,token_hash) =
   case when revoked_at is null then 1 else 0 end)
);
create index pos_installations_admin on public.pos_installations(tenant_id,admin_id,created_at desc);
alter table public.pos_installations enable row level security;
revoke all on public.pos_installations from public, anon, authenticated;
grant select,insert,update on public.pos_installations to service_role;

-- Only service-side actions can write. Authenticated clients see status fields only.
grant select(id,tenant_id,branch_id,admin_id,platform,manager,created_at,expires_at,connected_at,revoked_at)
 on public.pos_installations to authenticated;
create policy installation_owner on public.pos_installations for select to authenticated
 using (admin_id = auth.uid() and exists (
 select 1 from public.tenant_memberships m where m.user_id = auth.uid()
 and m.tenant_id = pos_installations.tenant_id and m.role='tenant_admin' and m.is_active));

create view public.pos_activation_targets with (security_invoker=true) as
 select b.tenant_id,b.id branch_id,b.name branch_name,t.name tenant_name,
 m.user_id admin_id,coalesce(s.display_name,p.display_name,m.user_id::text) admin_name
 from public.branches b join public.tenants t on t.id=b.tenant_id
 join public.tenant_memberships m on m.tenant_id=t.id
 join public.profiles p on p.id=m.user_id
 left join public.staff_profiles s on s.tenant_id=t.id and s.user_id=m.user_id
 where b.is_active and t.status='active' and m.is_active and m.role='tenant_admin'
 and (s.id is null or (s.is_active and (s.branch_id is null or s.branch_id=b.id)))
 and (select l.status in ('active','trial') and l.expires_at>now()
 from public.licenses l where l.tenant_id=t.id order by l.created_at desc limit 1);
revoke all on public.pos_activation_targets from public,anon,authenticated;
grant select on public.pos_activation_targets to service_role;

create view public.pos_live_tokens with (security_invoker=true) as
 select i.token_hash,i.tenant_id,i.branch_id,i.platform from public.pos_installations i
 join public.pos_activation_targets a using(tenant_id,branch_id,admin_id)
 where i.revoked_at is null and i.token_hash is not null;
revoke all on public.pos_live_tokens from public,anon,authenticated;
grant select on public.pos_live_tokens to service_role;

create function public.guard_pos_installation() returns trigger language plpgsql
set search_path = '' as $$
declare actor uuid; event_name text;
begin
 if new.revoked_at is null and not exists (select from public.pos_activation_targets a
   where a.tenant_id=new.tenant_id and a.branch_id=new.branch_id and a.admin_id=new.admin_id)
 then raise exception 'Inactive POS target'; end if;
 if tg_op='INSERT' then
   actor:=new.issued_by;
   if not exists(select from public.platform_admins where user_id=actor) then raise exception 'Invalid issuer'; end if;
   event_name:='issued';
 elsif new.revoked_at is not null then
   actor:=new.admin_id;
   event_name:='revoked';
 elsif old.expires_at<=now() or old.revoked_at is not null then raise exception 'Expired';
 elsif new.connected_at is not null then event_name:='connected';
 else actor:=new.admin_id; event_name:='claimed';
 end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
 values(actor,new.tenant_id,'installation.'||event_name,'pos_installation',new.id::text);
 return new;
end $$;
create trigger guard_pos_installation before insert or update on public.pos_installations
 for each row execute function public.guard_pos_installation();
