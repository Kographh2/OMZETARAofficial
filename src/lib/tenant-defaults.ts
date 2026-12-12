import type { TenantSettings } from "@/lib/types";

export function defaultTenantSettings(tenantId: string): TenantSettings {
  return {
    tenant_id: tenantId,
    receipt_footer: "Terima kasih telah berbelanja.",
    tax_percent: 0,
    tax_enabled: false,
    tax_name: "Pajak",
    service_charge_percent: 0,
    service_charge_enabled: false,
    service_charge_mode: "percent",
    service_charge_value: 0,
    tax_inclusive: false,
    min_order_idr: 0,
    accept_orders: true,
    open_days: [1, 2, 3, 4, 5, 6, 7],
    open_time: "08:00",
    close_time: "22:00",
    allow_dine_in: true,
    allow_takeaway: true,
    allow_pickup: true,
    customer_name_required: true,
    customer_phone_required: false,
    customer_notes_enabled: true,
    cashier_can_discount: false,
    cash_orders_enabled: true,
    cash_geofence_radius_m: 400,
    store_latitude: null,
    store_longitude: null,
    store_location_accuracy_m: null,
    store_location_updated_at: null,
    customer_display_enabled: true,
    bank_name: null,
    bank_account_number: null,
    bank_account_name: null,
    updated_at: new Date(0).toISOString(),
  };
}

export const DAY_LABELS: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

export function isStoreOpenAt(
  settings: Pick<TenantSettings, "open_days" | "open_time" | "close_time">,
  now = new Date(),
): boolean {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const weekday = weekdayMap[parts.find((part) => part.type === "weekday")?.value ?? "Mon"] ?? 1;
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  const current = hour * 60 + minute;

  const [openH, openM] = settings.open_time.split(":").map(Number);
  const [closeH, closeM] = settings.close_time.split(":").map(Number);
  const open = openH * 60 + (openM || 0);
  const close = closeH * 60 + (closeM || 0);

  if (!settings.open_days.includes(weekday)) return false;
  if (open === close) return true;
  if (open < close) return current >= open && current < close;

  if (current >= open) return true;
  const previousWeekday = weekday === 1 ? 7 : weekday - 1;
  return settings.open_days.includes(previousWeekday) && current < close;
}
