create table public.event_themes (
 singleton boolean primary key default true check(singleton),
 revision uuid not null default gen_random_uuid(),
 payload jsonb check(jsonb_typeof(payload)='object')
);
insert into public.event_themes default values;
alter table public.event_themes enable row level security;
revoke all on public.event_themes from public,anon,authenticated,service_role;
grant select on public.event_themes to service_role;
create function public.save_event_themes(actor uuid, expected uuid, config jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare rev uuid;
begin
 if not exists(select from public.platform_admins where user_id=actor and role='platform_super_admin') then raise insufficient_privilege; end if;
 if jsonb_typeof(config->'events') is distinct from 'array' or jsonb_array_length(config->'events')>60 then raise invalid_parameter_value; end if;
 update public.event_themes set payload=config,revision=gen_random_uuid() where singleton and revision=expected returning revision into rev;
 if found then
 insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(actor,'events.save','platform',rev::text,jsonb_build_object('enabled',config->'enabled','count',jsonb_array_length(config->'events'),'previous',expected));
 end if;
 return rev;
end $$;
revoke all on function public.save_event_themes(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_event_themes(uuid,uuid,jsonb) to service_role;
