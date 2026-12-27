-- Public content only. Writes are restricted to authenticated platform actions using service_role.
create table public.platform_publications (
 kind text primary key check(kind in ('bio','release')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 updated_at timestamptz not null default now()
);
alter table public.platform_publications enable row level security;
revoke all on public.platform_publications from anon,authenticated;
grant select on public.platform_publications to anon,authenticated;
grant all on public.platform_publications to service_role;
create policy public_read_publications on public.platform_publications for select using(true);
alter publication supabase_realtime add table public.platform_publications;
