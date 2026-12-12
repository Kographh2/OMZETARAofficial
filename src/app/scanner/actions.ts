"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import {
  generateScannerToken,
  getScannerSession,
  hashScannerToken,
  loadPairingToken,
  scannerCookieOptions,
} from "@/lib/scanner";
import {
  isScannerLicenseUsable,
  DISPLAY_SESSION_DAYS,
  SCANNER_COOKIE_NAME,
  SCANNER_SESSION_DAYS,
} from "@/lib/scanner-shared";

export async function confirmPairingAction(formData: FormData): Promise<void> {
  const rawToken = String(formData.get("token") ?? "");
  const requestHeaders = await headers();
  const limit = rateLimit(
    requestKeyFromHeaders(requestHeaders, "scanner-pair-confirm"),
    20,
    15 * 60_000,
  );
  if (!limit.ok) {
    redirect(
      `/scanner/pair/${encodeURIComponent(rawToken)}?error=Terlalu+banyak+percobaan+pairing.+Tunggu+beberapa+menit.`,
    );
  }
  const details = await loadPairingToken(rawToken);
  if (!details) {
    redirect(`/scanner/pair/${encodeURIComponent(rawToken)}?error=Tautan+pairing+tidak+valid+atau+kedaluwarsa.`);
  }

  const admin = createAdminClient();
  const { data: tenant } = await admin
    .from("tenants")
    .select("id, status")
    .eq("id", details.tenantId)
    .maybeSingle();
  if (!tenant || tenant.status !== "active") {
    redirect(`/scanner/pair/${encodeURIComponent(rawToken)}?error=Toko+tidak+aktif.`);
  }
  const { data: license } = await admin
    .from("licenses")
    .select("status, expires_at")
    .eq("tenant_id", details.tenantId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!isScannerLicenseUsable(license)) {
    redirect(`/scanner/pair/${encodeURIComponent(rawToken)}?error=Lisensi+toko+tidak+aktif.`);
  }

  const { data: consumed } = await admin
    .from("scanner_pairing_tokens")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", details.tokenId)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (!consumed) {
    redirect(`/scanner/pair/${encodeURIComponent(rawToken)}?error=Tautan+pairing+sudah+dipakai.`);
  }

  const sessionToken = generateScannerToken();
  const sessionDays =
    details.deviceType === "customer_display" ? DISPLAY_SESSION_DAYS : SCANNER_SESSION_DAYS;
  const expiresAt = new Date(Date.now() + sessionDays * 86_400_000).toISOString();
  const { data: session, error } = await admin
    .from("scanner_device_sessions")
    .insert({
      tenant_id: details.tenantId,
      device_id: details.deviceId,
      token_hash: hashScannerToken(sessionToken),
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (error || !session) {
    console.error("[scanner] session gagal:", error?.message ?? "no session");
    redirect(`/scanner/pair/${encodeURIComponent(rawToken)}?error=Sesi+perangkat+gagal+dibuat.+Minta+tautan+baru.`);
  }

  await admin
    .from("scanner_devices")
    .update({ status: "paired", paired_at: new Date().toISOString(), last_seen_at: new Date().toISOString() })
    .eq("id", details.deviceId);

  const cookieStore = await cookies();
  cookieStore.set(SCANNER_COOKIE_NAME, sessionToken, scannerCookieOptions(sessionDays));
  redirect(details.deviceType === "customer_display" ? "/display?paired=1" : "/scanner?paired=1");
}

export async function disconnectScannerAction(): Promise<void> {
  const session = await getScannerSession();
  if (session) {
    const admin = createAdminClient();
    await admin
      .from("scanner_device_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", session.sessionId);
  }
  const cookieStore = await cookies();
  cookieStore.delete(SCANNER_COOKIE_NAME);
  redirect("/scanner");
}
