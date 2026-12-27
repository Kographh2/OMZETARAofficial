import type { Order, Payment } from "../../types/api";

export function splitAmounts(payment?: Payment) {
  const cash = payment?.cash_portion_idr;
  if (payment?.status !== "paid" || payment.payment_method !== "qris" ||
      typeof cash !== "number" || !Number.isSafeInteger(cash) || cash <= 0 ||
      !Number.isSafeInteger(payment.amount_idr) || payment.amount_idr <= 0) return null;
  return { cash, qris: payment.amount_idr };
}

export const printKey = (tenant: string) => "omzetara:auto-print:" + tenant;

export function autoPrintEnabled(tenant: string) {
  try {
    return localStorage.getItem(printKey(tenant)) === "1";
  } catch {
    return false;
  }
}

export function lastSettlement() {
  try {
    return sessionStorage.getItem("last-paid");
  } catch {
    return null;
  }
}

// App.finishOrder writes last-paid. Ignore the existing value on reload
// and consume new settlements even when printing is disabled.
export function settlementTrigger(initial: string | null) {
  let previous = initial;
  return (order: Order, marker: string | null, enabled: boolean) => {
    if (!marker || marker === previous || marker !== order.id) return false;
    previous = marker;
    return enabled && Boolean(order.paid_at) &&
      !["cancelled", "refunded", "expired", "failed"].includes(order.status) &&
      !!order.payments?.some(p => p.order_id === order.id && p.status === "paid");
  };
}
