import { expect, it } from "vitest";
import type { Order } from "../../types/api";
import { settlementTrigger, splitAmounts } from "./receipt";

const payment = {
  id: "p", order_id: "o", payment_method: "qris", status: "paid",
  amount_idr: 35000, cash_portion_idr: 15000, paid_at: "2026-12-27T01:00:00Z",
};
const order = {
  id: "o", paid_at: payment.paid_at, status: "paid", payments: [payment],
  total_idr: 50000, items: [], branch_id: "b", order_number: "1",
  created_at: payment.paid_at, subtotal_idr: 50000, tax_idr: 0, discount_idr: 0, service_idr: 0,
} satisfies Order;

it("prints once for a new settlement, skipping history and reload", () => {
  const trigger = settlementTrigger(null);
  expect(trigger(order, "other", true)).toBe(false);
  expect(trigger(order, "o", true)).toBe(true);
  expect(trigger(order, "o", true)).toBe(false);
  expect(settlementTrigger("o")(order, "o", true)).toBe(false);
});

it("does not print retroactively or without a matching paid payment", () => {
  const trigger = settlementTrigger(null);
  expect(trigger(order, "o", false)).toBe(false);
  expect(trigger(order, "o", true)).toBe(false);
  for (const patch of [
    { paid_at: null }, { status: "refunded" }, { payments: [] },
    { payments: [{ ...payment, status: "processing" }] },
    { payments: [{ ...payment, order_id: "other" }] },
  ]) expect(settlementTrigger(null)({ ...order, ...patch }, "o", true)).toBe(false);
});

it("shows both portions only for paid split QRIS", () => {
  expect(splitAmounts(payment)).toEqual({ cash: 15000, qris: 35000 });
  expect(splitAmounts({ ...payment, status: "processing" })).toBeNull();
  expect(splitAmounts({ ...payment, payment_method: "cash" })).toBeNull();
  expect(splitAmounts({ ...payment, cash_portion_idr: 0 })).toBeNull();
});
