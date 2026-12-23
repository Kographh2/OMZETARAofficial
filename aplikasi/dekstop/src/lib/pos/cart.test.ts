import { describe, expect, it } from "vitest";
import {
  addToCart,
  canAdd,
  cartCount,
  cartSubtotal,
  removeFromCart,
  setQuantity,
  stockLimit,
} from "./cart";
import type { Product } from "../../types/api";

const product = (overrides: Partial<Product> = {}): Product => ({
  id: "p1",
  name: "Kopi Susu",
  price_idr: 18000,
  image_path: null,
  is_available: true,
  stock_quantity: 3,
  track_stock: true,
  category_id: "c1",
  ...overrides,
});

describe("cart", () => {
  it("adds, updates and removes lines", () => {
    const first = addToCart([], product());
    expect(first).toHaveLength(1);
    expect(first[0].quantity).toBe(1);

    const twice = addToCart(first, product());
    expect(twice[0].quantity).toBe(2);

    const updated = setQuantity(twice, "p1", 5);
    expect(updated[0].quantity).toBe(5);

    const removed = removeFromCart(updated, "p1");
    expect(removed).toHaveLength(0);
  });

  it("caps quantity at 99", () => {
    const capped = setQuantity(addToCart([], product(), 99), "p1", 500);
    expect(capped[0].quantity).toBe(99);
  });

  it("computes count and subtotal", () => {
    const lines = addToCart(addToCart([], product()), product({ id: "p2", price_idr: 12000 }), 2);
    expect(cartCount(lines)).toBe(3);
    expect(cartSubtotal(lines)).toBe(18000 + 24000);
  });

  it("reads stock limits and availability", () => {
    expect(stockLimit(product())).toBe(3);
    expect(stockLimit(product({ track_stock: false }))).toBeNull();
    expect(canAdd(product(), 3, 1)).toBe(false);
    expect(canAdd(product({ is_available: false }), 0, 1)).toBe(false);
  });
});