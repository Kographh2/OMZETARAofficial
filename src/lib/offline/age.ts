/**
 * Offline queues are replayed with the device timestamp that was recorded when
 * the transaction was saved. The server cannot trust the clock, so it rejects
 * queues that are too old or implausibly in the future. A small skew allowance
 * covers devices whose clocks are a few minutes ahead.
 */
export const OFFLINE_CLOCK_SKEW_MS = 5 * 60 * 1000;

export type OfflineQueueAge = "ok" | "expired" | "invalid";

export type OfflineQueueRejection = Exclude<OfflineQueueAge, "ok">;

export function checkOfflineQueueAge(
  queuedAt: string,
  maxAgeMs: number,
  now = Date.now(),
): OfflineQueueAge {
  const time = new Date(queuedAt).getTime();
  if (!Number.isFinite(time)) return "invalid";
  if (time > now + OFFLINE_CLOCK_SKEW_MS) return "invalid";
  if (now - time > maxAgeMs) return "expired";
  return "ok";
}
