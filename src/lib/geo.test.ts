import { describe, expect, it } from "vitest";
import { checkCashLocation, distanceMeters, isValidCoordinate } from "./geo";

const jakarta = { latitude: -6.2, longitude: 106.816666 };
const near = { latitude: -6.2005, longitude: 106.8167 };
const far = { latitude: -6.25, longitude: 106.9 };
const now = Date.parse("2026-06-15T00:00:00.000Z");

function location(lat: number, lon: number) {
  return {
    latitude: lat,
    longitude: lon,
    accuracyM: 20,
    capturedAt: new Date(now).toISOString(),
  };
}

describe("distanceMeters", () => {
  it("returns zero for the same point and a plausible city distance", () => {
    expect(distanceMeters(-6.2, 106.816666, -6.2, 106.816666)).toBe(0);
    const distance = distanceMeters(jakarta.latitude, jakarta.longitude, far.latitude, far.longitude);
    expect(distance).toBeGreaterThan(8_000);
    expect(distance).toBeLessThan(12_000);
  });
});

describe("checkCashLocation", () => {
  it("accepts a recent accurate location inside the radius", () => {
    const result = checkCashLocation(jakarta, 400, location(near.latitude, near.longitude), now);
    expect(result.ok).toBe(true);
    expect(result.distanceM).toBeLessThanOrEqual(400);
  });

  it("rejects a location outside the radius", () => {
    const result = checkCashLocation(jakarta, 400, location(far.latitude, far.longitude), now);
    expect(result.ok).toBe(false);
    expect(result.distanceM).toBeGreaterThan(400);
  });

  it("rejects missing store coordinates, stale fixes, and poor accuracy", () => {
    expect(
      checkCashLocation({ latitude: null, longitude: null }, 400, location(near.latitude, near.longitude), now).reason,
    ).toContain("Lokasi toko");
    expect(
      checkCashLocation(jakarta, 400, { ...location(near.latitude, near.longitude), capturedAt: "2026-06-14T23:50:00.000Z" }, now).ok,
    ).toBe(false);
    expect(
      checkCashLocation(jakarta, 400, { ...location(near.latitude, near.longitude), accuracyM: 250 }, now).ok,
    ).toBe(false);
  });

  it("clamps the effective radius to at least 50 m", () => {
    expect(checkCashLocation(jakarta, 10, location(jakarta.latitude, jakarta.longitude), now).ok).toBe(true);
  });

  it("allows an extended freshness window only when the offline queue asks for it", () => {
    const queuedAt = "2026-06-14T18:00:00.000Z";
    const stale = { ...location(near.latitude, near.longitude), capturedAt: queuedAt };
    expect(checkCashLocation(jakarta, 400, stale, now).ok).toBe(false);
    expect(checkCashLocation(jakarta, 400, stale, now, 24 * 60 * 60 * 1000).ok).toBe(true);
  });
});

describe("isValidCoordinate", () => {
  it("rejects out-of-range and non-finite values", () => {
    expect(isValidCoordinate(-6.2, 106.8)).toBe(true);
    expect(isValidCoordinate(-91, 106.8)).toBe(false);
    expect(isValidCoordinate(-6.2, 181)).toBe(false);
    expect(isValidCoordinate(Number.NaN, 106.8)).toBe(false);
  });
});
