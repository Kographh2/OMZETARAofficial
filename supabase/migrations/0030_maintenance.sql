begin;

-- Keep the current public ordering flag as the web switch.
alter table public.platform_settings
 add column maintenance_app boolean not null default false,
 add column maintenance_status text not null default 'working'
   check(maintenance_status in ('scheduled','working','checking')),
 add column maintenance_message text not null default '' check(char_length(maintenance_message)<=350),
 add column maintenance_revision uuid not null default gen_random_uuid();

create function public.read_maintenance() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'web',maintenance_mode,'app',maintenance_app,
  'message',case when maintenance_mode or maintenance_app then maintenance_message else '' end,
  'status',maintenance_status,'revision',maintenance_revision,
  'exempt',exists(select from public.platform_admins where user_id=auth.uid() and role='platform_super_admin')
 ) from public.platform_settings where id=1
$$;
revoke all on function public.read_maintenance() from public;
grant execute on function public.read_maintenance() to anon,authenticated;

create function public.configure_maintenance(p_actor uuid,p_web boolean,p_app boolean,p_status text,p_message text,p_expected uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare rev uuid:=gen_random_uuid();
begin
 if not exists(select from public.platform_admins where user_id=p_actor and role='platform_super_admin')
 then raise insufficient_privilege; end if;
 update public.platform_settings set maintenance_mode=p_web,maintenance_app=p_app,
  maintenance_status=p_status,maintenance_message=btrim(p_message),maintenance_revision=rev,updated_at=now(),updated_by=p_actor
 where id=1 and maintenance_revision=p_expected;
 if not found then raise exception 'STALE_MAINTENANCE'; end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(p_actor,null,'platform.maintenance_updated','platform_settings','1',
 jsonb_build_object('web',p_web,'app',p_app,'status',p_status,'revision',rev));
 return rev;
end $$;
revoke all on function public.configure_maintenance(uuid,boolean,boolean,text,text,uuid) from public,anon,authenticated;
grant execute on function public.configure_maintenance(uuid,boolean,boolean,text,text,uuid) to service_role;
commit;
