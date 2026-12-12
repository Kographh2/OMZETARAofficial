export const SCANNER_COOKIE_NAME = "omzetara_scanner";
export const SCANNER_SESSION_DAYS = 7;
export const DISPLAY_SESSION_DAYS = 365;
export const SCANNER_PAIR_TTL_MINUTES = 10;

export function isScannerLicenseUsable(
  license: { status: string; expires_at: string | null } | null | undefined,
  now = Date.now(),
): license is { status: string; expires_at: string } {
  if (!license) return false;
  if (!["active", "trial"].includes(license.status)) return false;
  if (!license.expires_at) return false;
  return new Date(license.expires_at).getTime() > now;
}

export function scannerLicenseDaysLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 86_400_000));
}

export interface PairingFormState {
  status: "idle" | "success" | "error";
  message?: string;
  deviceId?: string;
  deviceName?: string;
  pairUrl?: string;
  qrDataUrl?: string;
  expiresAt?: string;
}

export interface ScannerStatus {
  deviceName: string;
  tenantName: string;
  branchName: string | null;
  lastSeenAt: string | null;
}
