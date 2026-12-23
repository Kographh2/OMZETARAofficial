import { describe, expect, it } from "vitest";
import {
  buildCashPaymentInput,
  buildOrderInput,
  canPayCash,
  changeAmount,
  newIdempotencyKey,
  validateCashPayment,
} from "./checkout";

describe("checkout builders", () => {
  it("builds an unpaid POS order and a separate cash settlement key", () => {
    const order = buildOrderInput({
      branchId: "b1",
      items: [{ productId: "p1", quantity: 2 }],
      idempotencyKey: "order-key",
      customerName: "Budi",
    });

    expect(Object.values(order)).not.toContain(null);
    expect(order.source).toBe("pos");
    expect(order.order_type).toBe("takeaway");
    expect(order.payment_method).toBe("unpaid");
    expect(order.items).toEqual([{ productId: "p1", quantity: 2, optionValueIds: [] }]);
    expect(order.idempotency_key).toBe("order-key");
    expect(order.customer_name).toBe("Budi");

    expect(buildCashPaymentInput({ idempotencyKey: "pay-key", cashReceivedIdr: 50000 })).toEqual({
      idempotency_key: "pay-key",
      cash_received_idr: 50000,
    });
  });

  it("generates unique idempotency keys", () => {
    const first = newIdempotencyKey("order");
    const second = newIdempotencyKey("order");
    expect(first.startsWith("order-")).toBe(true);
    expect(first).not.toBe(second);
  });
});

describe("cash validation", () => {
  it("requires cash to cover the backend total", () => {
    expect(canPayCash(25000, 25000)).toBe(true);
    expect(canPayCash(25000, 24999)).toBe(false);
    expect(validateCashPayment(25000, 24999)).toContain("kurang");
    expect(validateCashPayment(25000, 50000)).toBeNull();
    expect(changeAmount(25000, 50000)).toBe(25000);
  });
});