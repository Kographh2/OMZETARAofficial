-- Disposable database after queue-fixture.sql
create schema auth;
create table auth.users(id uuid primary key);
alter table orders add total_idr bigint,add refunded_at timestamptz, add customer_name text;
create table payments(tenant_id uuid,order_id uuid,payment_method text,status text,metadata jsonb);
create table order_items(tenant_id uuid,order_id uuid,product_name_snapshot text,quantity int,line_total_idr bigint);
create function create_order(uuid,uuid,text,text,text,text,text,jsonb,jsonb,uuid,text,text,text,text,text) returns jsonb language plpgsql as $$
declare oid uuid:=gen_random_uuid();
begin
 insert into public.orders(id,tenant_id,source,total_idr,order_number) values(oid,$1,$3,15000,$12);
 return jsonb_build_object('order_id',oid,'replayed',false);
end $$;
create function transition_order_status(uuid,uuid,uuid,text,text,text) returns void language sql as $$
 update public.orders set status=$5 where tenant_id=$1 and id=$2
$$;
