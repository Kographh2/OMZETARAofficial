begin;
alter table public.platform_settings add column maintenance_steps jsonb not null default '{}';
update public.platform_settings set maintenance_steps=jsonb_build_object(maintenance_status,
 jsonb_build_object('message',maintenance_message,'at',coalesce(updated_at,now())))
 where maintenance_mode or maintenance_app;

create table public.status_updates(
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 kind text not null check(kind in ('scheduled','working','checking','resolved','news')),
 title text not null check(char_length(title) between 1 and 100),
 body text not null check(char_length(body)<=700)
);
create index status_updates_time on public.status_updates(created_at desc);
alter table public.status_updates enable row level security;
revoke all on public.status_updates from public,anon,authenticated,service_role;
grant select on public.status_updates to service_role;

create function public.record_progress() returns trigger language plpgsql security definer set search_path='' as $$
declare closing boolean:=(old.maintenance_mode and not new.maintenance_mode) or (old.maintenance_app and not new.maintenance_app);
 active boolean:=new.maintenance_mode or new.maintenance_app;
 channels text;
begin
 if closing and old.maintenance_status<>'checking' then raise exception 'CHECK_REQUIRED'; end if;
 if not (old.maintenance_mode or old.maintenance_app) then new.maintenance_steps:='{}'; end if;
 if closing then
  channels:=concat_ws(' dan ',case when old.maintenance_mode and not new.maintenance_mode then 'Web' end,
   case when old.maintenance_app and not new.maintenance_app then 'Aplikasi' end);
  insert into public.status_updates(kind,title,body) values('resolved',channels,'Pemeriksaan akhir selesai. Pemeliharaan dinonaktifkan.');
 end if;
 if active then
  channels:=concat_ws(' dan ',case when new.maintenance_mode then 'Web' end,case when new.maintenance_app then 'Aplikasi' end);
  if new.maintenance_status='scheduled' then new.maintenance_steps:='{}';
  elsif new.maintenance_status='working' then new.maintenance_steps:=new.maintenance_steps-'checking'; end if;
  new.maintenance_steps:=new.maintenance_steps||jsonb_build_object(new.maintenance_status,
   jsonb_build_object('message',new.maintenance_message,'at',now()));
  insert into public.status_updates(kind,title,body) values(new.maintenance_status,channels,new.maintenance_message);
 elsif closing then
  new.maintenance_steps:='{}';
  new.maintenance_message:='';
  new.maintenance_status:='scheduled';
 end if;
 return new;
end $$;
create trigger maintenance_progress before update of maintenance_revision,maintenance_mode,maintenance_app
 on public.platform_settings for each row
 when (new.maintenance_revision is distinct from old.maintenance_revision or new.maintenance_mode is distinct from old.maintenance_mode or new.maintenance_app is distinct from old.maintenance_app)
 execute function public.record_progress();

create or replace function public.read_maintenance() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'web',maintenance_mode,'app',maintenance_app,
  'message',case when maintenance_mode or maintenance_app then maintenance_message else '' end,
  'steps',maintenance_steps,'status',maintenance_status,'revision',maintenance_revision,
  'exempt',exists(select from public.platform_admins where user_id=auth.uid() and role='platform_super_admin')
 ) from public.platform_settings where id=1
$$;

create function public.publish_status_news(p_actor uuid,p_title text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare news uuid;
begin
 if not exists(select from public.platform_admins where user_id=p_actor and role='platform_super_admin')
 then raise insufficient_privilege; end if;
 if btrim(p_body)='' then raise exception 'EMPTY_BODY'; end if;
 insert into public.status_updates(kind,title,body) values('news',btrim(p_title),btrim(p_body)) returning id into news;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(p_actor,null,'platform.status_published','status_updates',news::text,'{}');
 return news;
end $$;
revoke all on function public.publish_status_news(uuid,text,text) from public,anon,authenticated;
grant execute on function public.publish_status_news(uuid,text,text) to service_role;
commit;
