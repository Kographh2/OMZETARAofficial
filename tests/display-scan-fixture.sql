-- After queue-fixture and points-fixture, disposable database only.
create table public.queue_demo(tenant_id uuid,enabled boolean,promo text check(length(promo)<=140));
create table public.pos_installations(id uuid,token_hash text);
create table public.qris_monitors(id uuid,installation_id uuid,tenant_id uuid,branch_id uuid,actor_id uuid,viewer_hash text,purpose text,payment_id uuid,pulse_at timestamptz);
alter table public.qris_live_monitors add id uuid;

create function public.qris_monitor_read(text) returns jsonb language sql as $$ select jsonb_build_object('state',case when $1='viewer' then 'paid' else 'qris' end) $$;
