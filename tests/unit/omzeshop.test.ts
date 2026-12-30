import { describe, it, expect } from "vitest";
import { quote, price, type Product } from "../../src/omzeshop/model";
import { applyHostRouting } from "../../src/lib/supabase/middleware";
import { NextRequest } from "next/server";
const rules = {
  jne: 12000,
  jnt: 11000,
  local_rate: 8000,
  promo: 10,
  cap: 5000,
  budget: 50000,
};
const product = { id: "x", price: 20000, discount: 10, grams: 501 } as Product;
describe("OMZESHOP", () => {
  it("membulatkan berat setelah menggabungkan seluruh produk", () => {
    expect(quote([{ product, qty: 2 }], "Lokal", rules)).toEqual({
      grams: 1002,
      goods: 36000,
      subsidy: 3600,
      shipping: 16000,
      total: 48450,
    });
    expect(
      quote([{ product: { ...product, grams: 500 }, qty: 2 }], "J&T", rules)
        .shipping,
    ).toBe(11000);
  });
  it("menghormati anggaran, batas dan rupiah bulat", () => {
    expect(price({ ...product, price: 12345 })).toBe(11111);
    expect(quote([{ product, qty: 5 }], "JNE", rules).subsidy).toBe(5000);
    expect(
      quote([{ product, qty: 5 }], "JNE", { ...rules, budget: 250 }).subsidy,
    ).toBe(250);
  });
  it("domain toko dan domain utama terpisah", () => {
    for (const path of ["/", "/toko-biru", "/produk/12"]) {
      const host = "store.omzetara.biz.id";
      const res = applyHostRouting(
        new NextRequest("https://" + host + path, { headers: { host } }),
      );
      expect(res?.headers.get("x-middleware-rewrite")).toBe(
        "https://" + host + "/omzeshop" + (path === "/" ? "" : path),
      );
    }
    const host = "omzetara.biz.id";
    expect(
      applyHostRouting(
        new NextRequest("https://" + host + "/", { headers: { host } }),
      ),
    ).toBeNull();
  });
});
