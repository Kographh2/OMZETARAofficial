-- Disposable database only, after tests/queue-fixture.sql and before 0018.
drop table qris_live_monitors;
alter table staff_profiles add column id uuid default gen_random_uuid();
alter table branches add primary key(id), add column name text;
alter table tenant_settings add column customer_display_enabled boolean;
create table profiles(id uuid primary key);
create table pos_installations(id uuid primary key,tenant_id uuid,branch_id uuid,platform text,token_hash text);
create table pos_live_tokens(token_hash text);
create table payments(id uuid primary key, order_id uuid,tenant_id uuid,status text,provider text,payment_method text,metadata jsonb,amount_idr bigint);
alter table orders add column total_idr bigint;

