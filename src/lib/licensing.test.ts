import { describe, expect, it } from "vitest";
import {
  calculatePaidPeriod,
  computeTenantAccess,
  isPromotionActive,
} from "@/lib/licensing";

const now = new Date("2026-06-15T03:00:00.000Z");
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

function access(
  tenantStatus: "active" | "grace_period" | "past_due" | "read_only" | "suspended" | "blocked" | "closed",
  license: { status: "trial" | "active" | "expired" | "suspended" | "revoked"; expires_at: string | null; bonus_days: number } | null,
  graceDays = 3,
) {
  return computeTenantAccess({ tenantStatus, license, now, graceDays });
}

describe("computeTenantAccess", () => {
  it("allows writes and public ordering for an active license", () => {
    const result = access("active", { status: "active", expires_at: inDays(10), bonus_days: 0 });
    expect(result.state).toBe("active");
    expect(result.canWrite).toBe(true);
    expect(result.canOrder).toBe(true);
    expect(result.daysLeft).toBe(10);
  });

  it("allows tenant writes but blocks public ordering during grace", () => {
    const result = access("grace_period", { status: "active", expires_at: inDays(5), bonus_days: 0 });
    expect(result.state).toBe("grace");
    expect(result.canWrite).toBe(true);
    expect(result.canOrder).toBe(false);
  });

  it("grants configured grace days after expiry, then read-only", () => {
    const inGrace = access("active", { status: "expired", expires_at: inDays(-2), bonus_days: 0 }, 3);
    expect(inGrace.state).toBe("grace");
    expect(inGrace.canWrite).toBe(true);
    expect(inGrace.canOrder).toBe(false);

    const beyondGrace = access("active", { status: "expired", expires_at: inDays(-10), bonus_days: 0 }, 3);
    expect(beyondGrace.state).toBe("read_only");
    expect(beyondGrace.canWrite).toBe(false);
    expect(beyondGrace.canOrder).toBe(false);
  });

  it("blocks suspended, closed, and revoked accounts", () => {
    expect(access("suspended", { status: "active", expires_at: inDays(10), bonus_days: 0 }).state).toBe("suspended");
    expect(access("blocked", { status: "active", expires_at: inDays(10), bonus_days: 0 }).state).toBe("blocked");
    expect(access("closed", { status: "active", expires_at: inDays(10), bonus_days: 0 }).state).toBe("blocked");
    expect(access("active", { status: "revoked", expires_at: inDays(10), bonus_days: 0 }).state).toBe("blocked");
    expect(access("active", { status: "suspended", expires_at: inDays(10), bonus_days: 0 }).state).toBe("suspended");
  });

  it("fails closed when no license or expiry exists", () => {
    const missing = access("active", null);
    expect(missing.state).toBe("unavailable");
    expect(missing.canWrite).toBe(false);
    expect(missing.canOrder).toBe(false);

    const noExpiry = access("active", { status: "active", expires_at: null, bonus_days: 0 });
    expect(noExpiry.state).toBe("read_only");
    expect(noExpiry.canWrite).toBe(false);
  });

  it("respects an explicit read-only tenant status", () => {
    const result = access("read_only", { status: "active", expires_at: inDays(30), bonus_days: 0 });
    expect(result.state).toBe("read_only");
    expect(result.canWrite).toBe(false);
  });
});

describe("calculatePaidPeriod", () => {
  it("adds paid months before applying bonus days", () => {
    const result = calculatePaidPeriod({
      start: new Date("2026-01-31T00:00:00.000Z"),
      months: 1,
      bonusDays: 60,
    });
    expect(result.paidPeriodStart.toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(result.paidPeriodEnd.toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(result.bonusDays).toBe(60);
    expect(result.expiresAt.toISOString()).toBe("2026-04-29T00:00:00.000Z");
  });

  it("normalizes invalid months and negative bonus days", () => {
    const result = calculatePaidPeriod({
      start: new Date("2026-03-01T00:00:00.000Z"),
      months: 0,
      bonusDays: -5,
    });
    expect(result.paidPeriodEnd.toISOString()).toBe("2026-04-01T00:00:00.000Z");
    expect(result.bonusDays).toBe(0);
    expect(result.expiresAt.toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });
});

describe("isPromotionActive", () => {
  const base = { is_active: true, starts_at: "2026-06-01T00:00:00.000Z", ends_at: "2026-07-01T00:00:00.000Z" };
  it("accepts a promotion inside its window", () => {
    expect(isPromotionActive(base, now)).toBe(true);
  });
  it("rejects inactive, future, and expired promotions", () => {
    expect(isPromotionActive({ ...base, is_active: false }, now)).toBe(false);
    expect(isPromotionActive({ ...base, starts_at: "2026-07-01T00:00:00.000Z" }, now)).toBe(false);
    expect(isPromotionActive({ ...base, ends_at: "2026-06-01T00:00:00.000Z" }, now)).toBe(false);
  });
});
