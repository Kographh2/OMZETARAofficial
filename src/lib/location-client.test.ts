import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describeLocationError,
  getCurrentPositionWithFallback,
} from "./location-client";

function stubEnvironment(options: {
  secure?: boolean;
  geolocation?: boolean;
  handler?: (success: (position: GeolocationPosition) => void, error: (error: GeolocationPositionError) => void, options: PositionOptions) => void;
}): Array<PositionOptions> {
  const calls: PositionOptions[] = [];
  const windowStub = { isSecureContext: options.secure ?? true };
  vi.stubGlobal("window", windowStub);
  vi.stubGlobal("navigator", {
    geolocation: options.geolocation === false
      ? undefined
      : {
          getCurrentPosition: (success: (position: GeolocationPosition) => void, error: (error: GeolocationPositionError) => void, positionOptions: PositionOptions) => {
            calls.push(positionOptions);
            options.handler?.(success, error, positionOptions);
          },
        },
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("location client helpers", () => {
  it("retries once with low accuracy after a high-accuracy timeout", async () => {
    const calls = stubEnvironment({
      handler: (_success, error, options) => {
        if (options.enableHighAccuracy) error({ code: 3 } as GeolocationPositionError);
        else {
          _success({
            coords: { latitude: -6.2, longitude: 106.816666, accuracy: 120 },
            timestamp: 0,
          } as GeolocationPosition);
        }
      },
    });

    const position = await getCurrentPositionWithFallback({ highAccuracyTimeoutMs: 10, lowAccuracyTimeoutMs: 20 });
    expect(calls.map((call) => call.enableHighAccuracy)).toEqual([true, false]);
    expect(position.coords.accuracy).toBe(120);
  });

  it("does not retry after permission denial", async () => {
    const calls = stubEnvironment({
      handler: (_success, error, options) => {
        if (options.enableHighAccuracy) error({ code: 1 } as GeolocationPositionError);
      },
    });

    await expect(getCurrentPositionWithFallback()).rejects.toMatchObject({ code: 1 });
    expect(calls).toHaveLength(1);
  });

  it("rejects when the page is not a secure context", async () => {
    const calls = stubEnvironment({ secure: false });
    await expect(getCurrentPositionWithFallback()).rejects.toThrow(/HTTPS/);
    expect(calls).toHaveLength(0);
  });

  it("maps Geolocation error codes to Indonesian guidance", () => {
    stubEnvironment({ secure: true, geolocation: true });
    expect(describeLocationError({ code: 1 }).message).toContain("Izin lokasi ditolak");
    expect(describeLocationError({ code: 2 }).message).toContain("Lokasi belum dapat ditemukan");
    expect(describeLocationError({ code: 3 }).message).toContain("Pengambilan lokasi terlalu lama");
  });
});