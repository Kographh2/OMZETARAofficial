export type LocationPermissionState = "granted" | "denied" | "prompt" | "unknown";

export type LocationFailureCode =
  | "insecure"
  | "unsupported"
  | "permission_denied"
  | "position_unavailable"
  | "timeout"
  | "invalid"
  | "unknown";

export interface LocationFailure {
  code: LocationFailureCode;
  message: string;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

export function isGeolocationAvailable(): boolean {
  if (!isBrowser()) return false;
  return Boolean(navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === "function");
}

export function isSecureContextAvailable(): boolean {
  return isBrowser() && window.isSecureContext === true;
}

export async function getGeolocationPermissionState(): Promise<LocationPermissionState> {
  if (!isBrowser() || !navigator.permissions?.query) return "unknown";
  try {
    const status = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
      return status.state;
    }
    return "unknown";
  } catch {
    // Safari and older browsers may not support the geolocation permission name.
    // Falling back to direct Geolocation calls is intentional.
    return "unknown";
  }
}

function geolocationError(code: unknown): LocationFailureCode {
  if (code === 1) return "permission_denied";
  if (code === 2) return "position_unavailable";
  if (code === 3) return "timeout";
  return "unknown";
}

function positionError(error: unknown): LocationFailureCode {
  if (error && typeof error === "object" && "code" in error) {
    return geolocationError((error as { code: unknown }).code);
  }
  return "unknown";
}

export function describeLocationError(error: unknown): LocationFailure {
  if (!isBrowser() || !isSecureContextAvailable()) {
    return {
      code: "insecure",
      message:
        "Deteksi lokasi membutuhkan koneksi HTTPS pada deployment. Buka halaman melalui https:// atau localhost.",
    };
  }
  if (!isGeolocationAvailable()) {
    return {
      code: "unsupported",
      message: "Browser atau perangkat ini tidak mendukung deteksi lokasi. Gunakan browser yang mendukung Geolocation.",
    };
  }

  const code = positionError(error);
  switch (code) {
    case "permission_denied":
      return {
        code,
        message:
          "Izin lokasi ditolak. Aktifkan izin lokasi browser dan perangkat, lalu coba lagi.",
      };
    case "position_unavailable":
      return {
        code,
        message:
          "Lokasi belum dapat ditemukan. Periksa GPS atau koneksi perangkat, lalu coba lagi.",
      };
    case "timeout":
      return {
        code,
        message: "Pengambilan lokasi terlalu lama. Coba kembali.",
      };
    case "invalid":
      return {
        code,
        message: "Koordinat lokasi yang diterima browser tidak valid. Coba kembali.",
      };
    default:
      return {
        code,
        message: "Deteksi lokasi gagal. Coba kembali atau gunakan lokasi manual.",
      };
  }
}

export interface GeolocationOptions {
  highAccuracyTimeoutMs?: number;
  lowAccuracyTimeoutMs?: number;
}

/**
 * Tries high accuracy first. If the device cannot produce a fix quickly
 * (GPS unavailable, indoors, or timeout), it retries once with low accuracy
 * (Wi-Fi/cell/network). Permission denial is never retried.
 */
export function getCurrentPositionWithFallback(
  options: GeolocationOptions = {},
): Promise<GeolocationPosition> {
  if (!isBrowser() || !isGeolocationAvailable()) {
    return Promise.reject(
      new Error("Geolocation tidak tersedia. Browser atau perangkat tidak mendukung deteksi lokasi."),
    );
  }
  if (!isSecureContextAvailable()) {
    return Promise.reject(new Error("Geolocation memerlukan koneksi HTTPS."));
  }

  const highTimeout = options.highAccuracyTimeoutMs ?? 12_000;
  const lowTimeout = options.lowAccuracyTimeoutMs ?? 20_000;

  return new Promise<GeolocationPosition>((resolve, reject) => {
    let lowStarted = false;

    const failHigh = (error: unknown) => {
      const code = positionError(error);
      if (code === "permission_denied") {
        reject(error);
        return;
      }
      if (lowStarted) {
        reject(error);
        return;
      }
      lowStarted = true;
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: lowTimeout,
        maximumAge: 60_000,
      });
    };

    navigator.geolocation.getCurrentPosition(resolve, failHigh, {
      enableHighAccuracy: true,
      timeout: highTimeout,
      maximumAge: 0,
    });
  });
}

export function isFreshLocation(capturedAt: string, maxAgeMs = 120_000, now = Date.now()): boolean {
  const captured = new Date(capturedAt).getTime();
  return Number.isFinite(captured) && Math.abs(now - captured) <= maxAgeMs;
}