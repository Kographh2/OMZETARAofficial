import { expect, it, vi } from "vitest";
import { localScope, restore, syncSale, type Sale } from "./localSales";
import type { CashierMe, Order, Product } from "./types/api";

function fixture() {
  const sale: Sale = {
    id: "order-a",
    payment: "pay-a",
    at: 1,
    total: 5000,
    received: 10000,
    lines: [{ productId: "a", quantity: 1, name: "Teh" }],
    notes: "Tanpa gula",
    attempts: 0,
    next: 0,
    log: [],
  };
  const order = {
    id: "server",
    branch_id: "b",
    total_idr: 5000,
    paid_at: null,
  } as Order;
  const paid = {
    ...order,
    paid_at: "now",
    payments: [{ payment_method: "cash", status: "paid", amount_idr: 5000 }],
  } as Order;
  const client = {
    createOrder: vi.fn(async () => order),
    order: vi.fn(async () => order),
    payCash: vi.fn(async () => paid),
  };
  const checkpoint = vi.fn();
  const run = () =>
    syncSale(client, sale, "token", "t", "b", checkpoint, () => true);
  return { client, sale, checkpoint, run, order, paid };
}

it("retains notes and payment key across an interrupted sale", async () => {
  const { client, run, checkpoint, sale } = fixture();
  client.payCash.mockRejectedValueOnce(new Error("timeout"));
  await expect(run()).rejects.toThrow("timeout");
  expect(checkpoint).toHaveBeenCalledOnce();
  expect(sale.done).toBeFalsy();
  expect(client.createOrder).toHaveBeenCalledWith(
    expect.objectContaining({
      notes: "Tanpa gula",
      idempotency_key: "order-a",
      payment_method: "unpaid",
    }),
    "token",
    "t",
    "order-a",
  );
  await run();
  expect(client.createOrder).toHaveBeenCalledOnce();
  expect(client.order).toHaveBeenCalledWith("server", "token", "t");
  for (const n of [1, 2])
    expect(client.payCash).toHaveBeenNthCalledWith(
      n,
      "server",
      { idempotencyKey: "pay-a", cashReceivedIdr: 10000 },
      "token",
      "t",
    );
  expect(sale.done).toBe(true);
});

it("reconciles a lost response without collecting twice", async () => {
  const { client, run, sale, paid } = fixture();
  client.createOrder.mockResolvedValueOnce(paid);
  await run();
  expect(client.payCash).not.toHaveBeenCalled();
  expect(sale.done).toBe(true);
});

it.each([
  { total_idr: 5100 },
  { branch_id: "other" },
  { status: "cancelled" },
  { paid_at: "now" },
])("halts on unsafe server state %o", async (patch) => {
  const { client, order, run, sale } = fixture();
  Object.assign(order, patch);
  await expect(run()).rejects.toThrow();
  expect(client.payCash).not.toHaveBeenCalled();
  expect(sale.done).toBeFalsy();
});

it("restores current prices and checks availability", () => {
  const { sale } = fixture();
  const product = { id: "a", is_available: true, price_idr: 6000 } as Product;
  expect(restore(sale, [product])[0].product.price_idr).toBe(6000);
  expect(() => restore(sale, [{ ...product, is_available: false }])).toThrow();
});

it("separates local data by store, branch and user", () => {
  const scope = (tenant = "t", branch = "b", user = "u") =>
    localScope({
      tenant: { id: tenant },
      branch: { id: branch },
      user: { id: user },
    } as CashierMe);
  expect(
    new Set([scope(), scope("x"), scope("t", "x"), scope("t", "b", "x")]).size,
  ).toBe(4);
  expect(localScope(null)).toBe("");
});
