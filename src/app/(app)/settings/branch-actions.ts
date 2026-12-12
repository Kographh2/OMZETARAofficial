"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import { firstIssue } from "@/lib/validation";

export type BranchSettingsState = { ok: boolean; message: string };

const branchSettingsSchema = z.object({
  branchId: z.string().uuid(),
  taxEnabled: z.boolean(),
  taxName: z.string().trim().min(1, "Nama pajak wajib diisi.").max(60),
  taxPercent: z.coerce.number().min(0).max(100),
  serviceChargeEnabled: z.boolean(),
  serviceChargeMode: z.enum(["percent", "amount"]),
  serviceChargeValue: z.coerce.number().min(0).max(1_000_000_000),
  latitude: z.coerce.number().min(-90).max(90).nullable(),
  longitude: z.coerce.number().min(-180).max(180).nullable(),
  accuracyM: z.coerce.number().min(0).max(1000).nullable(),
});

function readNumber(value: FormDataEntryValue | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readBoolean(value: FormDataEntryValue | null): boolean {
  return value === "on" || value === "true";
}

export async function saveBranchSettingsAction(input: {
  branchId: string;
  taxEnabled: boolean;
  taxName: string;
  taxPercent: number;
  serviceChargeEnabled: boolean;
  serviceChargeMode: "percent" | "amount";
  serviceChargeValue: number;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
}): Promise<BranchSettingsState> {
  try {
    const context = await requireTenantContext();
    const parsed = branchSettingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

    const admin = createAdminClient();
    const { data: membership } = await admin
      .from("tenant_memberships")
      .select("role, is_active")
      .eq("tenant_id", context.tenant.id)
      .eq("user_id", context.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (!membership) return { ok: false, message: "Sesi Anda tidak valid untuk toko ini." };

    const isAdmin = membership.role === "tenant_admin";
    if (!isAdmin) {
      const { data: staff } = await admin
        .from("staff_profiles")
        .select("branch_id, can_manage_branch_settings")
        .eq("tenant_id", context.tenant.id)
        .eq("user_id", context.user.id)
        .maybeSingle();

      if (
        !staff?.can_manage_branch_settings ||
        staff.branch_id !== parsed.data.branchId
      ) {
        return { ok: false, message: "Anda tidak berizin mengubah cabang ini." };
      }
    }

    const { data: branch } = await admin
      .from("branches")
      .select("id")
      .eq("id", parsed.data.branchId)
      .eq("tenant_id", context.tenant.id)
      .maybeSingle();

    if (!branch) return { ok: false, message: "Cabang tidak ditemukan." };

    const { error } = await admin.from("branch_settings").upsert({
      tenant_id: context.tenant.id,
      branch_id: parsed.data.branchId,
      tax_enabled: parsed.data.taxEnabled,
      tax_name: parsed.data.taxName,
      tax_percent: parsed.data.taxPercent,
      service_charge_enabled: parsed.data.serviceChargeEnabled,
      service_charge_mode: parsed.data.serviceChargeMode,
      service_charge_value: parsed.data.serviceChargeValue,
      store_latitude: parsed.data.latitude,
      store_longitude: parsed.data.longitude,
      store_location_accuracy_m: parsed.data.accuracyM,
      store_location_updated_at:
        parsed.data.latitude !== null && parsed.data.longitude !== null
          ? new Date().toISOString()
          : null,
      updated_by: context.user.id,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.error("[branch-settings] gagal menyimpan:", error.message);
      return { ok: false, message: "Pengaturan cabang gagal disimpan." };
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "branch.settings_updated",
      targetType: "branch",
      targetId: parsed.data.branchId,
      metadata: {
        tax_enabled: parsed.data.taxEnabled,
        tax_percent: parsed.data.taxPercent,
        service_charge_enabled: parsed.data.serviceChargeEnabled,
        service_charge_mode: parsed.data.serviceChargeMode,
        service_charge_value: parsed.data.serviceChargeValue,
      },
    });

    revalidatePath("/settings/branches");
    revalidatePath("/settings");
    revalidatePath("/pos");
    return { ok: true, message: "Pengaturan cabang disimpan." };
  } catch (error) {
    console.error("[branch-settings] gagal:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Pengaturan cabang gagal disimpan." };
  }
}

export async function saveBranchLocationAction(input: {
  branchId: string;
  latitude: number;
  longitude: number;
  accuracyM: number;
}): Promise<BranchSettingsState> {
  try {
    const context = await requireTenantContext();
    const schema = z.object({
      branchId: z.string().uuid(),
      latitude: z.number().finite().min(-90).max(90),
      longitude: z.number().finite().min(-180).max(180),
      accuracyM: z.number().finite().min(0).max(1000),
    });
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Koordinat lokasi tidak valid." };
    if (parsed.data.accuracyM > 300) {
      return { ok: false, message: "Akurasi lokasi terlalu rendah. Coba di area terbuka." };
    }

    const admin = createAdminClient();
    const { data: membership } = await admin
      .from("tenant_memberships")
      .select("role, is_active")
      .eq("tenant_id", context.tenant.id)
      .eq("user_id", context.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!membership) return { ok: false, message: "Sesi Anda tidak valid untuk toko ini." };

    const isAdmin = membership.role === "tenant_admin";
    if (!isAdmin) {
      const { data: staff } = await admin
        .from("staff_profiles")
        .select("branch_id, can_manage_branch_settings")
        .eq("tenant_id", context.tenant.id)
        .eq("user_id", context.user.id)
        .maybeSingle();
      if (!staff?.can_manage_branch_settings || staff.branch_id !== parsed.data.branchId) {
        return { ok: false, message: "Anda tidak berizin mengubah lokasi cabang ini." };
      }
    }

    const { data: branch } = await admin
      .from("branches")
      .select("id")
      .eq("id", parsed.data.branchId)
      .eq("tenant_id", context.tenant.id)
      .maybeSingle();
    if (!branch) return { ok: false, message: "Cabang tidak ditemukan." };

    const { error } = await admin.from("branch_settings").upsert({
      tenant_id: context.tenant.id,
      branch_id: parsed.data.branchId,
      store_latitude: parsed.data.latitude,
      store_longitude: parsed.data.longitude,
      store_location_accuracy_m: parsed.data.accuracyM,
      store_location_updated_at: new Date().toISOString(),
      updated_by: context.user.id,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.error("[branch-location] gagal menyimpan:", error.message);
      return { ok: false, message: "Lokasi cabang gagal disimpan." };
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "branch.store_location_updated",
      targetType: "branch",
      targetId: parsed.data.branchId,
      metadata: { accuracy_m: parsed.data.accuracyM },
    });

    revalidatePath("/settings/branches");
    revalidatePath("/settings");
    revalidatePath("/pos");
    return { ok: true, message: "Lokasi cabang diperbarui." };
  } catch (error) {
    console.error("[branch-location] gagal:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Lokasi cabang gagal disimpan." };
  }
}


