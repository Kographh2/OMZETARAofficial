import type { Order } from "../../types/api";

export interface QrisTicket {
  orderId: string;
  paymentId: string;
  amountIdr: number;
  cashPortionIdr?: number;
  content: string;
  environment: "production" | "sandbox";
  expiresAt: string;
}

export function validateTicket(
  ticket: QrisTicket,
  order: Order,
  requested?: number,
) {
  const cash = ticket?.cashPortionIdr ?? 0;
  if (
    !ticket ||
    ticket.orderId !== order.id ||
    !ticket.paymentId ||
    !ticket.content ||
    !["production", "sandbox"].includes(ticket.environment) ||
    !Number.isSafeInteger(ticket.amountIdr) ||
    !Number.isSafeInteger(cash) ||
    cash < 0 ||
    order.total_idr - cash < 100 ||
    (requested !== undefined && requested !== cash) ||
    ticket.amountIdr < order.total_idr - cash ||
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
    Number(p.cash_portion_idr ?? 0) === (ticket.cashPortionIdr ?? 0) &&
    Number(p.amount_idr) === order.total_idr - (ticket.cashPortionIdr ?? 0)
  )
    return "paid";
  if (order.paid_at || p.status === "under_review" || p.status === "processing")
    return "review";
  return "waiting";
}
