import type { CreateOrderRequest } from "../../types/api";

export function newIdempotencyKey(prefix: string): string {
  const uuid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${uuid}`;
}

export function buildOrderInput(params: {
  branchId: string;
  items: Array<{ productId: string; quantity: number }>;
  idempotencyKey: string;
  orderType?: "dine_in" | "takeaway" | "pickup";
  customerName?: string | null;
  notes?: string | null;
}): CreateOrderRequest {
  return {
    source: "pos",
    order_type: params.orderType ?? "takeaway",
    ...(params.customerName?.trim() ? { customer_name: params.customerName.trim() } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    items: params.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      optionValueIds: [],
    })),
    payment_method: "unpaid",
    idempotency_key: params.idempotencyKey,
  };
}

export function buildCashPaymentInput(params: {
  idempotencyKey: string;
  cashReceivedIdr: number;
}) {
  return {
    idempotency_key: params.idempotencyKey,
    cash_received_idr: Math.round(params.cashReceivedIdr),
  };
}

export function canPayCash(totalIdr: number, cashReceivedIdr: number): boolean {
  return Number.isSafeInteger(totalIdr) && totalIdr > 0 && Number.isSafeInteger(cashReceivedIdr) && cashReceivedIdr >= totalIdr;
}

export function changeAmount(totalIdr: number, cashReceivedIdr: number): number {
  return Math.max(0, Math.round(cashReceivedIdr - totalIdr));
}

export function validateCashPayment(totalIdr: number, cashReceivedIdr: number): string | null {
  if (!Number.isSafeInteger(totalIdr) || totalIdr <= 0) return "Total pesanan tidak valid.";
  if (!Number.isSafeInteger(cashReceivedIdr)) return "Masukkan jumlah uang diterima.";
  if (cashReceivedIdr < totalIdr) return "Uang diterima kurang dari total pesanan.";
  return null;
}