import { describe, expect, it } from "vitest";
import { extractCashToken } from "./scanner-cash";

describe("extractCashToken", () => {
  it("extracts the token from a public status URL", () => {
    expect(extractCashToken("/order/warung-sari/status/public-token?cashToken=cash-token-value")).toBe(
      "cash-token-value",
    );
  });

  it("extracts the token from an absolute URL", () => {
    expect(extractCashToken("https://pos.example.com/order/warung-sari/status/public-token?cashToken=abc123")).toBe(
      "abc123",
    );
  });

  it("accepts a raw token", () => {
    expect(extractCashToken("  cash-token-value-abcdefgh  ")).toBe("cash-token-value-abcdefgh");
  });

  it("rejects QRIS order links and short strings", () => {
    expect(extractCashToken("/order/warung-sari/status/public-token")).toBeNull();
    expect(extractCashToken("1234567890")).toBeNull();
  });
});