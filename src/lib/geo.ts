import type { CashLocationInput } from "@/lib/types";

const EARTH_RADIUS_M = 6_371_000;
const MAX_LOCATION_AGE_MS = 2 * 60_000;
const MAX_ACCURACY_M = 200;

export interface StoreLocation {
  latitude: number | null;
  longitude: number | null;
}

export interface CashLocationCheck {
  ok: boolean;
  distanceM: number | null;
  reason: string | null;
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function distanceMeters(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(toLat - fromLat);
  const dLon = toRadians(toLon - fromLon);
  const lat1 = toRadians(fromLat);
  const lat2 = toRadians(toLat);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a)));
}

export function checkCashLocation(
  store: StoreLocation,
  radiusM: number,
  location: CashLocationInput | null | undefined,
  now = Date.now(),
  maxAgeMs = MAX_LOCATION_AGE_MS,
): CashLocationCheck {
  if (store.latitude === null || store.longitude === null) {
    return { ok: false, distanceM: null, reason: "Lokasi toko belum diatur." };
  }
  if (!location) {
    return { ok: false, distanceM: null, reason: "Lokasi belum diverifikasi." };
  }
  if (!isValidCoordinate(location.latitude, location.longitude)) {
    return { ok: false, distanceM: null, reason: "Koordinat lokasi tidak valid." };
  }
  if (!Number.isFinite(location.accuracyM) || location.accuracyM <= 0 || location.accuracyM > MAX_ACCURACY_M) {
    return { ok: false, distanceM: null, reason: "Akurasi lokasi belum memadai." };
  }
  const capturedAt = new Date(location.capturedAt).getTime();
  if (!Number.isFinite(capturedAt) || Math.abs(now - capturedAt) > maxAgeMs) {
    return { ok: false, distanceM: null, reason: "Lokasi sudah kedaluwarsa. Coba lagi." };
  }
  const distance = distanceMeters(
    store.latitude,
    store.longitude,
    location.latitude,
    location.longitude,
  );
  if (distance > Math.max(50, Math.round(radiusM))) {
    return {
      ok: false,
      distanceM: distance,
      reason: `Pembayaran tunai hanya tersedia dalam radius ${Math.round(radiusM)} m dari toko.`,
    };
  }
  return { ok: true, distanceM: distance, reason: null };
}
