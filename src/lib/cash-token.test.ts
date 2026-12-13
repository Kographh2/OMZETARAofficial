import { describe, expect, it } from "vitest";
import { cashStatusUrl, generateCashToken, hashCashToken } from "./cash-token";

describe("cash confirmation tokens", () => {
  it("generates a long opaque token and hashes it deterministically", () => {
    const token = generateCashToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hashCashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCashToken(token)).toBe(hashCashToken(token));
    expect(hashCashToken(`${token}x`)).not.toBe(hashCashToken(token));
  });

  it("builds the customer status URL with the token safely encoded", () => {
    const url = cashStatusUrl("warung-sari", "public-token", "a/b+c=d");
    expect(url).toContain("/order/warung-sari/status/public-token?cashToken=");
    expect(url).toContain("a%2Fb%2Bc%3Dd");
  });
});