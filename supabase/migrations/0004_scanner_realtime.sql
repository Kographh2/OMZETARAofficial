-- OMZETARA: stream scanner scan events to authenticated POS sessions.
-- RLS still applies: only tenant members can read these rows.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'scanner_scan_events'
     )
  then
    alter publication supabase_realtime add table public.scanner_scan_events;
  end if;
end $$;
