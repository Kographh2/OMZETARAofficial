export const CUSTOMER_DISPLAY_STATE_EVENT = "pos-state";
export const CUSTOMER_DISPLAY_READY_EVENT = "display-ready";

export type CustomerDisplayMode = "cart" | "order";

export interface CustomerDisplayItem {
  name: string;
  quantity: number;
  unitPriceIdr: number;
  lineTotalIdr: number;
  modifiers?: string[];
}

export interface CustomerDisplayState {
  mode: CustomerDisplayMode;
  tenantName: string;
  orderNumber: string | null;
  items: CustomerDisplayItem[];
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  serviceChargeIdr: number;
  platformFeeIdr: number;
  totalIdr: number;
  paymentMethod: "qris" | "cash" | "unpaid" | null;
  paymentStatus: string | null;
  orderStatus: string | null;
  qrisDataUrl: string | null;
  message: string | null;
  updatedAt: string;
}

export function customerDisplayChannelName(channelKey: string): string {
  return `customer-display:${channelKey}`;
}

function safeInteger(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

function safeText(value: unknown, max = 120): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

export function normalizeCustomerDisplayState(
  input: unknown,
  fallbackTenantName: string,
): CustomerDisplayState | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const mode = raw.mode === "order" ? "order" : raw.mode === "cart" ? "cart" : null;
  if (!mode) return null;
  const items = Array.isArray(raw.items)
    ? raw.items
        .slice(0, 80)
        .map((item): CustomerDisplayItem | null => {
          if (!item || typeof item !== "object") return null;
          const row = item as Record<string, unknown>;
          const name = safeText(row.name, 120);
          if (!name) return null;
          const quantity = Math.max(0, Math.min(999, safeInteger(row.quantity, 1)));
          const unitPriceIdr = Math.max(0, safeInteger(row.unitPriceIdr));
          const lineTotalIdr = Math.max(0, safeInteger(row.lineTotalIdr, unitPriceIdr * quantity));
          const modifiers = Array.isArray(row.modifiers)
            ? row.modifiers
                .map((value) => safeText(value, 80))
                .filter((value): value is string => Boolean(value))
                .slice(0, 8)
            : [];
          return { name, quantity, unitPriceIdr, lineTotalIdr, modifiers };
        })
        .filter((item): item is CustomerDisplayItem => Boolean(item))
    : [];
  const paymentMethod =
    raw.paymentMethod === "qris" || raw.paymentMethod === "cash" || raw.paymentMethod === "unpaid"
      ? raw.paymentMethod
      : null;
  const qrisDataUrl =
    typeof raw.qrisDataUrl === "string" && raw.qrisDataUrl.startsWith("data:image/")
      ? raw.qrisDataUrl
      : null;

  return {
    mode,
    tenantName: safeText(raw.tenantName, 80) ?? fallbackTenantName,
    orderNumber: safeText(raw.orderNumber, 40),
    items,
    subtotalIdr: Math.max(0, safeInteger(raw.subtotalIdr)),
    discountIdr: Math.max(0, safeInteger(raw.discountIdr)),
    taxIdr: Math.max(0, safeInteger(raw.taxIdr)),
    serviceChargeIdr: Math.max(0, safeInteger(raw.serviceChargeIdr)),
    platformFeeIdr: Math.max(0, safeInteger(raw.platformFeeIdr)),
    totalIdr: Math.max(0, safeInteger(raw.totalIdr)),
    paymentMethod,
    paymentStatus: safeText(raw.paymentStatus, 40),
    orderStatus: safeText(raw.orderStatus, 40),
    qrisDataUrl,
    message: safeText(raw.message, 240),
    updatedAt:
      typeof raw.updatedAt === "string" && Number.isFinite(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function emptyCustomerDisplayState(tenantName: string): CustomerDisplayState {
  return {
    mode: "cart",
    tenantName,
    orderNumber: null,
    items: [],
    subtotalIdr: 0,
    discountIdr: 0,
    taxIdr: 0,
    serviceChargeIdr: 0,
    platformFeeIdr: 0,
    totalIdr: 0,
    paymentMethod: null,
    paymentStatus: null,
    orderStatus: null,
    qrisDataUrl: null,
    message: null,
    updatedAt: new Date().toISOString(),
  };
}
