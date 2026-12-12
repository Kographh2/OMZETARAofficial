-- OMZETARA: offline order provenance.
-- Orders created while a device was offline are synced through the normal
-- server-authoritative order pipeline. `offline_created_at` preserves the
-- device timestamp for support, reporting, and reconciliation only. It never
-- changes payment status and never marks an order as paid.

alter table public.orders
  add column if not exists offline_created_at timestamptz;

create index if not exists orders_offline_created_idx
  on public.orders (tenant_id, offline_created_at)
  where offline_created_at is not null;

comment on column public.orders.offline_created_at is
  'Client timestamp when an offline cash order was queued. Server creation time remains created_at.';

comment on table public.orders is
  'Orders. Offline cash orders are replayed with the original idempotency key; payment status is only settled by verified provider callbacks or explicit cash confirmation.';
