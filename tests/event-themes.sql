do $$
declare admin_id uuid := (select user_id from public.platform_admins where role='platform_super_admin' limit 1);
old_rev uuid := (select revision from public.event_themes);
cfg jsonb := '{"enabled":false,"motion":false,"events":[]}';
begin
assert not has_table_privilege('anon','public.event_themes','select');
assert not has_function_privilege('authenticated','public.save_event_themes(uuid,uuid,jsonb)','execute');
begin
perform public.save_event_themes(gen_random_uuid(),old_rev,cfg);
raise exception 'non-admin accepted';
exception when insufficient_privilege then null;
end;
assert public.save_event_themes(admin_id,old_rev,cfg) is not null;
assert public.save_event_themes(admin_id,old_rev,cfg) is null;
assert exists(select from public.audit_logs where action='events.save');
end $$;
