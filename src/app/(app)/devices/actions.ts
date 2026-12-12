"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/server";
import { requireWritableTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import { firstIssue, scannerDeviceSchema } from "@/lib/validation";
import { scannerPairUrl } from "@/lib/config";
import { generateScannerToken, hashScannerToken } from "@/lib/scanner";
import {
  SCANNER_PAIR_TTL_MINUTES,
  type PairingFormState,
} from "@/lib/scanner-shared";

function pairingError(message: string): PairingFormState {
  return { status: "error", message };
}

export async function createDevicePairingAction(
  _previous: PairingFormState,
  formData: FormData,
): Promise<PairingFormState> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = scannerDeviceSchema.safeParse({
      deviceId: formData.get("deviceId"),
      deviceName: formData.get("deviceName"),
      deviceType: formData.get("deviceType"),
      branchId: formData.get("branchId"),
    });
    if (!parsed.success) return pairingError(firstIssue(parsed.error));

    const admin = createAdminClient();
    if (parsed.data.branchId) {
      const { data: branch } = await admin
        .from("branches")
        .select("id")
        .eq("id", parsed.data.branchId)
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (!branch) return pairingError("Cabang tidak ditemukan.");
    }

    let deviceId = parsed.data.deviceId;
    if (deviceId) {
      const { data: device } = await admin
        .from("scanner_devices")
        .select("id, revoked_at")
        .eq("id", deviceId)
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (!device) return pairingError("Perangkat tidak ditemukan.");
      if (device.revoked_at) return pairingError("Perangkat sudah dicabut. Buat perangkat baru.");
      const { error } = await admin
        .from("scanner_devices")
        .update({
          device_name: parsed.data.deviceName,
          device_type: parsed.data.deviceType,
          branch_id: parsed.data.branchId ?? null,
          status: "unpaired",
          paired_at: null,
        })
        .eq("id", deviceId)
        .eq("tenant_id", context.tenant.id);
      if (error) return pairingError("Perangkat gagal diperbarui.");
      await admin
        .from("scanner_device_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("device_id", deviceId)
        .is("revoked_at", null);
    } else {
      const { data: device, error } = await admin
        .from("scanner_devices")
        .insert({
          tenant_id: context.tenant.id,
          branch_id: parsed.data.branchId ?? null,
          device_name: parsed.data.deviceName,
          device_type: parsed.data.deviceType,
          status: "unpaired",
        })
        .select("id")
        .single();
      if (error || !device) return pairingError("Perangkat gagal dibuat.");
      deviceId = device.id;
    }

    const token = generateScannerToken();
    const expiresAt = new Date(Date.now() + SCANNER_PAIR_TTL_MINUTES * 60_000).toISOString();
    await admin
      .from("scanner_pairing_tokens")
      .update({ consumed_at: new Date().toISOString() })
      .eq("device_id", deviceId)
      .is("consumed_at", null);
    const { error: tokenError } = await admin.from("scanner_pairing_tokens").insert({
      tenant_id: context.tenant.id,
      device_id: deviceId,
      branch_id: parsed.data.branchId ?? null,
      token_hash: hashScannerToken(token),
      expires_at: expiresAt,
      created_by: context.user.id,
    });
    if (tokenError) return pairingError("Tautan pairing gagal dibuat.");

    const pairUrl = scannerPairUrl(token);
    const qrDataUrl = await QRCode.toDataURL(pairUrl, {
      width: 320,
      margin: 1,
      color: { dark: "#0B1F44", light: "#FFFFFF" },
    });

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "scanner.pairing_created",
      targetType: "scanner_device",
      targetId: deviceId,
      metadata: { device_type: parsed.data.deviceType, branch_id: parsed.data.branchId ?? null },
    });
    revalidatePath("/devices");

    return {
      status: "success",
      message:
        pairUrl.startsWith("https://")
          ? "Tautan pairing siap. Pindai QR pada ponsel dan konfirmasi."
          : "Tautan pairing dibuat, tetapi host bukan HTTPS. Kamera ponsel memerlukan HTTPS.",
      deviceId,
      deviceName: parsed.data.deviceName,
      pairUrl,
      qrDataUrl,
      expiresAt,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[scanner] pairing gagal:", error instanceof Error ? error.message : "unknown");
    return pairingError("Tautan pairing gagal dibuat.");
  }
}

export async function revokeDeviceAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenantAdmin();
  const deviceId = String(formData.get("deviceId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(deviceId)) {
    redirect("/devices?notif=Perangkat+tidak+valid.&kind=error");
  }
  const admin = createAdminClient();
  const { data: device } = await admin
    .from("scanner_devices")
    .select("id, device_name")
    .eq("id", deviceId)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!device) redirect("/devices?notif=Perangkat+tidak+ditemukan.&kind=error");

  await admin
    .from("scanner_device_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("device_id", deviceId)
    .is("revoked_at", null);
  await admin
    .from("scanner_pairing_tokens")
    .update({ consumed_at: new Date().toISOString() })
    .eq("device_id", deviceId)
    .is("consumed_at", null);
  const { error } = await admin
    .from("scanner_devices")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("id", deviceId)
    .eq("tenant_id", context.tenant.id);
  if (error) redirect("/devices?notif=Perangkat+gagal+dicabut.&kind=error");

  await writeAuditLog({
    actorUserId: context.user.id,
    tenantId: context.tenant.id,
    action: "scanner.device_revoked",
    targetType: "scanner_device",
    targetId: deviceId,
    metadata: { device_name: device.device_name },
  });
  revalidatePath("/devices");
  redirect("/devices?notif=Perangkat+dicabut.+Sesi+scanning+langsung+berhenti.&kind=success");
}
