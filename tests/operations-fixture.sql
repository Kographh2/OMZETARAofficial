-- Disposable PostgreSQL only. Run this fixture, 0028_operations.sql, then operations.sql.
create role anon;
create role authenticated;
create role service_role;
create table tenants(id uuid primary key,status text);
create table branches(id uuid primary key,tenant_id uuid,is_active boolean);
create table profiles(id uuid primary key);
create table tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active boolean);
create table staff_profiles(tenant_id uuid,user_id uuid,branch_id uuid,is_active boolean);
create table licenses(tenant_id uuid,status text,expires_at timestamptz,created_at timestamptz);
create table orders(id uuid primary key,tenant_id uuid,branch_id uuid,paid_at timestamptz,refunded_at timestamptz,status text,order_number text,customer_name text,order_type text,notes text);
create table payments(id uuid primary key,tenant_id uuid,order_id uuid,payment_method text,status text,amount_idr bigint,cash_portion_idr bigint,split_actor uuid,metadata jsonb);
create table audit_logs(actor_user_id uuid,tenant_id uuid,action text,target_type text,target_id text,metadata_redacted jsonb);
create table order_items(id uuid,tenant_id uuid,order_id uuid,product_name_snapshot text,quantity int,notes text,options_snapshot jsonb);
create function transition_order_status(uuid,uuid,uuid,text,text,text) returns void language sql as $$
 update public.orders set status=$5 where tenant_id=$1 and id=$2
$$;
