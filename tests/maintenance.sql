-- Disposable empty test DB only. Apply the migration after this setup.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table platform_settings(id int primary key, maintenance_mode boolean not null, updated_at timestamptz,updated_by uuid);
create table platform_admins(user_id uuid primary key,role text);
create table audit_logs(actor_user_id uuid,tenant_id uuid,action text,target_type text,target_id text,metadata_redacted jsonb);
insert into platform_settings values (1,false,now(),null);
