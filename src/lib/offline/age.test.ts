import { describe, expect, it } from "vitest";
import { checkOfflineQueueAge, OFFLINE_CLOCK_SKEW_MS } from "@/lib/offline/age";

const NOW = new Date("2026-06-15T12:00:00.000Z").getTime();
const DAY = 24 * 60 * 60 * 1000;

describe("checkOfflineQueueAge", () => {
  it("accepts a recent queue", () => {
    expect(checkOfflineQueueAge(new Date(NOW - 60_000).toISOString(), DAY, NOW)).toBe("ok");
  });

  it("accepts a clock a few minutes ahead within the skew allowance", () => {
    expect(
      checkOfflineQueueAge(
        new Date(NOW + OFFLINE_CLOCK_SKEW_MS - 1_000).toISOString(),
        DAY,
        NOW,
      ),
    ).toBe("ok");
  });

  it("rejects a timestamp far in the future", () => {
    expect(
      checkOfflineQueueAge(
        new Date(NOW + OFFLINE_CLOCK_SKEW_MS + 1_000).toISOString(),
        DAY,
        NOW,
      ),
    ).toBe("invalid");
  });

  it("rejects an unparseable timestamp", () => {
    expect(checkOfflineQueueAge("kemarin", DAY, NOW)).toBe("invalid");
  });

  it("expires a queue older than the limit", () => {
    expect(checkOfflineQueueAge(new Date(NOW - DAY - 1).toISOString(), DAY, NOW)).toBe(
      "expired",
    );
  });

  it("keeps a queue exactly at the limit", () => {
    expect(checkOfflineQueueAge(new Date(NOW - DAY).toISOString(), DAY, NOW)).toBe("ok");
  });
});
