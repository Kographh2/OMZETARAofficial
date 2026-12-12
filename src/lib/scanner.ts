import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import {
  isScannerLicenseUsable,
  SCANNER_COOKIE_NAME,
  SCANNER_SESSION_DAYS,
  scannerLicenseDaysLeft,
} from "@/lib/scanner-shared";
import type { TenantAccess } from "@/lib/types";

export function hashScannerToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateScannerToken(): string {
  return randomBytes(32).toString("base64url");
}

export interface ScannerSessionDevice {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  displayChannelKey: string;
  branchId: string | null;
  branchName: string | null;
  sessionId: string;
  access: TenantAccess;
}

interface DeviceJoin {
  id: string;
  device_name: string;
  device_type: string;
  display_channel_key: string;
  status: string;
  revoked_at: string | null;
  branch_id: string | null;
  tenant_id: string;
  branches: { name: string } | { name: string }[] | null;
  tenants: { name: string; slug: string; status: string } | { name: string; slug: string; status: string }[] | null;
}

function firstJoin<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export async function getScannerSession(): Promise<ScannerSessionDevice | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SCANNER_COOKIE_NAME)?.value;
  if (!raw) return null;

  const admin = createAdminClient();
  const { data } = await admin
    .from("scanner_device_sessions")
    .select(
      "id, tenant_id, device_id, expires_at, revoked_at, scanner_devices(id, device_name, device_type, display_channel_key, status, revoked_at, branch_id, tenant_id, branches(name), tenants(name, slug, status))",
    )
    .eq("token_hash", hashScannerToken(raw))
    .maybeSingle();

  if (!data?.scanner_devices) return null;
  const session = data as unknown as {
    id: string;
    tenant_id: string;
    device_id: string;
    expires_at: string;
    revoked_at: string | null;
    scanner_devices: DeviceJoin | DeviceJoin[];
  };
  if (session.revoked_at || new Date(session.expires_at).getTime() <= Date.now()) return null;
  const device = firstJoin(session.scanner_devices);
  if (!device || device.revoked_at || device.status === "revoked") return null;
  const tenant = firstJoin(device.tenants);
  const branch = firstJoin(device.branches);

  const { data: licenseData } = await admin
    .from("licenses")
    .select("*")
    .eq("tenant_id", device.tenant_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!tenant || tenant.status !== "active" || !licenseData) return null;
  const license = licenseData as {
    status: string;
    expires_at: string | null;
    plan_id: string | null;
  };
  if (!isScannerLicenseUsable(license)) return null;

  await Promise.all([
    admin
      .from("scanner_device_sessions")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", session.id),
    admin
      .from("scanner_devices")
      .update({ last_seen_at: new Date().toISOString(), status: "paired" })
      .eq("id", device.id),
  ]);

  const access: TenantAccess = {
    state: "active",
    licenseStatus: license.status as TenantAccess["licenseStatus"],
    canWrite: true,
    canOrder: true,
    expiresAt: license.expires_at,
    daysLeft: scannerLicenseDaysLeft(license.expires_at),
    message: "Perangkat terhubung.",
    planCode: null,
    planName: null,
  };

  return {
    tenantId: device.tenant_id,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    deviceId: device.id,
    deviceName: device.device_name,
    deviceType: device.device_type,
    displayChannelKey: device.display_channel_key,
    branchId: device.branch_id,
    branchName: branch?.name ?? null,
    sessionId: session.id,
    access,
  };
}

export interface PairingTokenDetails {
  tokenId: string;
  tenantId: string;
  tenantName: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  branchId: string | null;
  branchName: string | null;
  expiresAt: string;
}

export async function loadPairingToken(rawToken: string): Promise<PairingTokenDetails | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("scanner_pairing_tokens")
    .select(
      "id, tenant_id, device_id, expires_at, consumed_at, branch_id, scanner_devices(device_name, device_type, revoked_at, tenants(name)), branches(name)",
    )
    .eq("token_hash", hashScannerToken(rawToken))
    .maybeSingle();
  if (!data?.scanner_devices) return null;
  if (data.consumed_at) return null;
  if (new Date(data.expires_at).getTime() <= Date.now()) return null;
  const device = firstJoin(data.scanner_devices as unknown as DeviceJoin);
  if (!device || device.revoked_at) return null;
  const tenant = firstJoin(device.tenants);
  const branch = firstJoin(
    data.branches as unknown as { name: string } | { name: string }[] | null,
  );
  return {
    tokenId: data.id,
    tenantId: data.tenant_id,
    tenantName: tenant?.name ?? "Toko",
    deviceId: data.device_id,
    deviceName: device.device_name,
    deviceType: device.device_type,
    branchId: data.branch_id,
    branchName: branch?.name ?? null,
    expiresAt: data.expires_at,
  };
}

export function scannerCookieOptions(maxAgeDays = SCANNER_SESSION_DAYS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeDays * 24 * 60 * 60,
  };
}
