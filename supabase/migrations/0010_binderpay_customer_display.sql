-- OMZETARA: BinderPay QRIS, cash geofence, and customer display support.
-- Additive migration. Review in staging before production.

alter table public.tenant_settings
  add column if not exists cash_orders_enabled boolean not null default true,
  add column if not exists cash_geofence_radius_m integer not null default 400,
  add column if not exists store_latitude double precision,
  add column if not exists store_longitude double precision,
  add column if not exists store_location_accuracy_m numeric(10, 2),
  add column if not exists store_location_updated_at timestamptz,
  add column if not exists customer_display_enabled boolean not null default true;

alter table public.tenant_settings drop constraint if exists tenant_settings_cash_geofence_radius_check;
alter table public.tenant_settings
  add constraint tenant_settings_cash_geofence_radius_check
  check (cash_geofence_radius_m between 50 and 5000);

alter table public.tenant_settings drop constraint if exists tenant_settings_store_latitude_check;
alter table public.tenant_settings
  add constraint tenant_settings_store_latitude_check
  check (store_latitude is null or (store_latitude between -90 and 90));

alter table public.tenant_settings drop constraint if exists tenant_settings_store_longitude_check;
alter table public.tenant_settings
  add constraint tenant_settings_store_longitude_check
  check (store_longitude is null or (store_longitude between -180 and 180));

alter table public.tenant_settings drop constraint if exists tenant_settings_store_location_pair_check;
alter table public.tenant_settings
  add constraint tenant_settings_store_location_pair_check
  check ((store_latitude is null) = (store_longitude is null));

alter table public.tenant_settings drop constraint if exists tenant_settings_store_location_accuracy_check;
alter table public.tenant_settings
  add constraint tenant_settings_store_location_accuracy_check
  check (store_location_accuracy_m is null or store_location_accuracy_m >= 0);

alter table public.scanner_devices drop constraint if exists scanner_devices_device_type_check;
alter table public.scanner_devices
  add constraint scanner_devices_device_type_check
  check (device_type in ('phone_camera', 'hid_scanner', 'customer_display'));

alter table public.scanner_devices
  add column if not exists display_channel_key text not null
  default encode(gen_random_bytes(24), 'hex');

create unique index if not exists scanner_devices_display_channel_uidx
  on public.scanner_devices (display_channel_key);

create index if not exists scanner_devices_tenant_type_idx
  on public.scanner_devices (tenant_id, device_type)
  where revoked_at is null;

create unique index if not exists payments_one_active_online_method_uidx
  on public.payments (tenant_id, order_id)
  where payment_method in ('cash', 'qris')
    and status in ('created', 'awaiting_customer', 'processing', 'under_review', 'paid', 'refunded');

comment on column public.tenant_settings.cash_orders_enabled is
  'Allow public online orders to choose cash payment within the store geofence.';
comment on column public.tenant_settings.cash_geofence_radius_m is
  'Maximum distance in metres where online cash payment is allowed.';
comment on column public.tenant_settings.store_latitude is
  'Store latitude captured by a tenant admin when no location existed or on explicit re-detection.';
comment on column public.tenant_settings.store_longitude is
  'Store longitude captured by a tenant admin when no location existed or on explicit re-detection.';
comment on column public.tenant_settings.customer_display_enabled is
  'Enable a paired customer-facing display for POS cart and QRIS state.';
comment on column public.scanner_devices.display_channel_key is
  'Random broadcast channel key used by an authenticated customer display.';
