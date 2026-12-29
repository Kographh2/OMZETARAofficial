import type { OrderStatus, TenantRole } from "@/lib/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Menunggu",
  accepted: "Diterima",
  preparing: "Disiapkan",
  ready: "Siap",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const ORDER_STATUS_TONES: Record<OrderStatus, "warning" | "info" | "accent" | "positive" | "danger"> = {
  pending: "warning",
  accepted: "info",
  preparing: "accent",
  ready: "positive",
  completed: "positive",
  cancelled: "danger",
};

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function allowedTransitions(from: OrderStatus): OrderStatus[] {
  return TRANSITIONS[from] ?? [];
}

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  role: TenantRole,
): boolean {
  if (!TRANSITIONS[from]?.includes(to)) return false;
  if (to === "cancelled" && role === "cashier") {
    return from === "pending";
  }
  return true;
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === "completed" || status === "cancelled";
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  created: "Dibuat",
  awaiting_customer: "Menunggu pembayaran",
  processing: "Diproses",
  paid: "Lunas",
  failed: "Gagal",
  expired: "Kedaluwarsa",
  cancelled: "Dibatalkan",
  refunded: "Dikembalikan",
  under_review: "Ditinjau",
};

export function paymentStatusTone(status: string): "warning" | "info" | "positive" | "danger" | "neutral" {
  if (status === "paid") return "positive";
  if (status === "failed" || status === "expired" || status === "cancelled") return "danger";
  if (status === "processing" || status === "under_review") return "info";
  if (status === "awaiting_customer" || status === "created") return "warning";
  return "neutral";
}

export function paymentMethodLabel(method: string | null | undefined): string {
  const labels: Record<string, string> = {
    cash: "Tunai",
    va: "Virtual Account",
    qris: "QRIS",
    transfer: "Transfer manual (lama)",
    qris_sandbox: "QRIS lama",
    unpaid: "Belum dibayar",
  };
  return method ? labels[method] ?? method : "—";
}
