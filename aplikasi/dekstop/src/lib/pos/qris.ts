import type { Order } from "../../types/api";

export interface QrisTicket {
  orderId: string;
  paymentId: string;
  amountIdr: number;
  content: string;
  environment: "production" | "sandbox";
  expiresAt: string;
}

export function validateTicket(ticket: QrisTicket, order: Order) {
  if (
    !ticket ||
    ticket.orderId !== order.id ||
    !ticket.paymentId ||
    !ticket.content ||
    !["production", "sandbox"].includes(ticket.environment) ||
    !Number.isSafeInteger(ticket.amountIdr) ||
    ticket.amountIdr < order.total_idr ||
    !(Date.parse(ticket.expiresAt) > Date.now())
  )
    throw new Error("QRIS tidak valid atau kedaluwarsa.");
}

export function paymentState(order: Order, ticket: QrisTicket) {
  if (order.id !== ticket.orderId || order.status === "cancelled")
    return "stopped";
  const p = order.payments?.find(
    (row) =>
      row.id === ticket.paymentId &&
      row.order_id === order.id &&
      row.provider === "binderpay" &&
      row.payment_method === "qris",
  );
  if (!p || ["failed", "cancelled", "expired", "refunded"].includes(p.status))
    return "stopped";
  if (
    ticket.environment === "production" &&
    order.paid_at &&
    p.status === "paid" &&
    Number(p.amount_idr) === order.total_idr
  )
    return "paid";
  if (order.paid_at || p.status === "under_review" || p.status === "processing")
    return "review";
  return "waiting";
}
