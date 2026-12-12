import { describe, expect, it } from "vitest";
import { orderStatusPath, parseOrderStatusLink } from "./order-links";

describe("parseOrderStatusLink", () => {
  it("accepts path and absolute URLs to a tenant order status", () => {
    expect(parseOrderStatusLink("/order/demo-kopi/status/abcDEF_12345")).toEqual({
      slug: "demo-kopi",
      token: "abcDEF_12345",
    });
    expect(
      parseOrderStatusLink("https://contoh.id/order/toko-1/status/token-12345678?from=qr"),
    ).toEqual({ slug: "toko-1", token: "token-12345678" });
    expect(parseOrderStatusLink("/order/toko-1/status/token-12345678/")).toEqual({
      slug: "toko-1",
      token: "token-12345678",
    });
  });

  it("rejects product codes and unrelated paths", () => {
    expect(parseOrderStatusLink("SKU-12345678")).toBeNull();
    expect(parseOrderStatusLink("/orders/demo/status/token-12345678")).toBeNull();
    expect(parseOrderStatusLink("/order/demo/status/short")).toBeNull();
    expect(parseOrderStatusLink("/order/DEMO/status/token-12345678")).toBeNull();
    expect(parseOrderStatusLink("https://contoh.id/menu/demo/status/token-12345678")).toBeNull();
    expect(parseOrderStatusLink("")).toBeNull();
  });

  it("builds an encoded status path", () => {
    expect(orderStatusPath("kopi-senja", "token_12345")).toBe(
      "/order/kopi-senja/status/token_12345",
    );
  });
});
