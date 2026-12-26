-- Disposable PostgreSQL database only. Apply 0021 after this fixture.
create role anon;
create role authenticated;
create role service_role;
create table tenants(id uuid primary key,name text,slug text,status text,ordering_enabled boolean);
create table tenant_settings(tenant_id uuid,accept_orders boolean);
create table tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active boolean);
create table staff_profiles(tenant_id uuid,user_id uuid,branch_id uuid,is_active boolean);
create table branches(id uuid,tenant_id uuid,is_active boolean);
create table orders(id uuid primary key,tenant_id uuid,branch_id uuid,created_by uuid,source text,order_number text,status text default 'pending',created_at timestamptz default now(),paid_at timestamptz);
create table audit_logs(actor_user_id uuid,tenant_id uuid,action text,target_type text,target_id text);
create table qris_live_monitors(viewer_hash text,payment_id uuid,pulse_at timestamptz,tenant_id uuid,actor_id uuid,branch_id uuid);

create schema realtime;
create table wakes(topic text);
create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
 insert into public.wakes values($3)
$$;
