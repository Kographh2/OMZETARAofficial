import { describe, expect, it } from "vitest";
import { paymentState, validateTicket, type QrisTicket } from "./qris";
import type { Order } from "../../types/api";

const ticket: QrisTicket = {
  orderId: "o",
  paymentId: "p",
  environment: "production",
  content: "test",
  amountIdr: 12345,
  expiresAt: new Date(Date.now() + 60000).toISOString(),
};
const payment = {
  id: "p",
  order_id: "o",
  provider: "binderpay",
  payment_method: "qris",
  status: "awaiting_customer",
  amount_idr: 12345,
  paid_at: null,
};
const order = {
  id: "o",
  total_idr: 12345,
  paid_at: null,
  payments: [payment],
} as Order;

describe("QRIS", () => {
  it("requires a matching verified payment and a settled order", () => {
    expect(paymentState(order, ticket)).toBe("waiting");
    const paid = { ...order, payments: [{ ...payment, status: "paid" }] };
    expect(paymentState(paid, ticket)).not.toBe("paid");
    const settled = { ...paid, paid_at: new Date().toISOString() };
    expect(paymentState(settled, ticket)).toBe("paid");
    expect(
      paymentState(settled, { ...ticket, environment: "sandbox" }),
    ).not.toBe("paid");
    expect(paymentState(settled, { ...ticket, paymentId: "other" })).toBe(
      "stopped",
    );
    expect(paymentState({ ...settled, total_idr: 1 }, ticket)).not.toBe("paid");
  });
  it("requires both components to match the confirmed split", () => {
    const split = { ...ticket, cashPortionIdr: 5000, amountIdr: 7345 };
    expect(() => validateTicket(split, order, 5000)).not.toThrow();
    expect(() => validateTicket(split, order, 6000)).toThrow();
    expect(() =>
      validateTicket({ ...split, amountIdr: 7344 }, order),
    ).toThrow();
    const sale = {
      ...order,
      paid_at: new Date().toISOString(),
      payments: [
        {
          ...payment,
          status: "paid",
          amount_idr: 7345,
          cash_portion_idr: 5000,
        },
      ],
    };
    expect(paymentState(sale, split)).toBe("paid");
    expect(paymentState(sale, ticket)).not.toBe("paid");
    expect(paymentState({ ...sale, paid_at: null }, split)).not.toBe("paid");
  });
  it("rejects stale or mismatched codes", () => {
    expect(() => validateTicket(ticket, order)).not.toThrow();
    expect(() => validateTicket({ ...ticket, orderId: "x" }, order)).toThrow();
    expect(() =>
      validateTicket({ ...ticket, expiresAt: "2020-01-01" }, order),
    ).toThrow();
    expect(() => validateTicket({ ...ticket, amountIdr: 1 }, order)).toThrow();
  });
});
