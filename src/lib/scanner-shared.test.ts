import { describe, expect, it } from "vitest";
import { isScannerLicenseUsable, scannerLicenseDaysLeft } from "./scanner-shared";

const now = new Date("2026-06-15T00:00:00.000Z").getTime();

describe("isScannerLicenseUsable", () => {
  it("accepts active and trial licenses before expiry", () => {
    expect(
      isScannerLicenseUsable(
        { status: "active", expires_at: "2026-07-15T00:00:00.000Z" },
        now,
      ),
    ).toBe(true);
    expect(
      isScannerLicenseUsable(
        { status: "trial", expires_at: "2026-07-15T00:00:00.000Z" },
        now,
      ),
    ).toBe(true);
  });

  it("rejects missing, suspended, and expired licenses", () => {
    expect(isScannerLicenseUsable(null, now)).toBe(false);
    expect(isScannerLicenseUsable({ status: "active", expires_at: null }, now)).toBe(false);
    expect(
      isScannerLicenseUsable(
        { status: "suspended", expires_at: "2026-07-15T00:00:00.000Z" },
        now,
      ),
    ).toBe(false);
    expect(
      isScannerLicenseUsable(
        { status: "active", expires_at: "2026-06-15T00:00:00.000Z" },
        now,
      ),
    ).toBe(false);
  });
});

describe("scannerLicenseDaysLeft", () => {
  it("rounds up remaining days and clamps at zero", () => {
    expect(scannerLicenseDaysLeft("2026-06-16T00:00:00.000Z", now)).toBe(1);
    expect(scannerLicenseDaysLeft("2026-06-14T00:00:00.000Z", now)).toBe(0);
  });
});
