begin;
create schema if not exists vault;
create extension if not exists supabase_vault with schema vault;

create table public.merchant_channels(
 tenant_id uuid primary key references public.tenants(id),
 use_main boolean not null,
 partner text unique,
 secret_id uuid,
 allow_qris boolean not null default false,
 allow_va boolean not null default false,
 web_qris boolean not null default false,
 web_va boolean not null default false,
 revision uuid not null default gen_random_uuid(),
 check((use_main and partner is null and secret_id is null) or
 (not use_main and partner is not null and secret_id is not null))
);
create unique index one_direct_owner on public.merchant_channels(use_main) where use_main;
create table public.branch_channels(
 branch_id uuid primary key references public.branches(id) on delete cascade,
 tenant_id uuid not null references public.merchant_channels(tenant_id),
 qris boolean not null, va boolean not null
);
alter table public.merchant_channels enable row level security;
alter table public.branch_channels enable row level security;
revoke all on public.merchant_channels,public.branch_channels from public,anon,authenticated,service_role;
grant select on public.merchant_channels,public.branch_channels to service_role;
insert into public.merchant_channels(tenant_id,use_main,allow_qris)
 select tenant_id,true,true from public.pos_qris_owner;
insert into public.branch_channels(branch_id,tenant_id,qris,va)
 select branch_id,tenant_id,enabled,false from public.pos_branch_qris;
revoke execute on function public.set_branch_app_qris(uuid,uuid,uuid,boolean,boolean,uuid) from service_role;

create function public.save_channels(a uuid,t uuid,b uuid,mode text,q boolean,v boolean,expected uuid,partner_in text,key_in text)
returns void language plpgsql security definer set search_path='' as $$
declare m public.merchant_channels; sid uuid;
begin
 if mode not in ('main','direct','grant','store') or mode is null then raise insufficient_privilege;end if;
 if mode='store' then
  if not exists(select from public.tenant_memberships where tenant_id=t and user_id=a and is_active and role='tenant_admin') then raise insufficient_privilege;end if;
 elsif not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 perform 1 from public.tenants where id=t for update;
 select * into m from public.merchant_channels where tenant_id=t for update;
 if m.revision is distinct from expected then raise exception 'STALE_CONFIG';end if;
 if mode in ('main','direct') then
  if m.tenant_id is not null then raise exception 'ALREADY_LINKED';end if;
  if mode='direct' then
   if nullif(trim(partner_in),'') is null or key_in is null then raise exception 'INVALID_PROJECT';end if;
   sid:=vault.create_secret(key_in);
  end if;
  insert into public.merchant_channels(tenant_id,use_main,partner,secret_id,allow_qris,allow_va)
  values(t,mode='main',case when mode='direct' then trim(partner_in) end,sid,q,v);
 elsif m.tenant_id is null then raise exception 'NOT_LINKED';
 elsif mode='grant' then
  update public.merchant_channels set allow_qris=q,allow_va=v,web_qris=web_qris and q,web_va=web_va and v,revision=gen_random_uuid() where tenant_id=t;
  update public.branch_channels set qris=qris and q,va=va and v where tenant_id=t;
 else
  if (q and not m.allow_qris) or (v and not m.allow_va) then raise insufficient_privilege;end if;
  if b is null then
   update public.merchant_channels set web_qris=q,web_va=v where tenant_id=t;
  else
   if not exists(select from public.branches where id=b and tenant_id=t and is_active) then raise exception 'INVALID_BRANCH';end if;
   insert into public.branch_channels values(b,t,q,v) on conflict(branch_id) do update set qris=q,va=v where public.branch_channels.tenant_id=t;
  end if;
  update public.merchant_channels set revision=gen_random_uuid() where tenant_id=t;
 end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(a,t,'payments.'||mode,'merchant_channels',coalesce(b,t)::text,jsonb_build_object('qris',q,'va',v));
end $$;

create function public.payment_channels(t uuid,b uuid,with_key boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('main',m.use_main,'partner',m.partner,
 'qris',m.allow_qris and case when b is null then m.web_qris else coalesce(c.qris,false) end,
 'va',m.allow_va and case when b is null then m.web_va else coalesce(c.va,false) end,
 'key',case when with_key and not m.use_main then (select decrypted_secret from vault.decrypted_secrets where id=m.secret_id) end)
 from public.merchant_channels m left join public.branch_channels c on c.tenant_id=t and c.branch_id=b
 where m.tenant_id=t and (b is null or exists(select from public.branches where id=b and tenant_id=t and is_active))
$$;
revoke all on function public.save_channels(uuid,uuid,uuid,text,boolean,boolean,uuid,text,text),public.payment_channels(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.save_channels(uuid,uuid,uuid,text,boolean,boolean,uuid,text,text),public.payment_channels(uuid,uuid,boolean) to service_role;
commit;
