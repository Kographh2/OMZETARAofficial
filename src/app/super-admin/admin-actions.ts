"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import {
  broadcastSchema,
  firstIssue,
  licenseActivationSchema,
  planSchema,
  platformExpenseSchema,
  platformSettingsSchema,
  promotionSchema,
  tenantStatusActionSchema,
} from "@/lib/validation";

function safeReturn(value: FormDataEntryValue | null, fallback: string): string {
  if (typeof value === "string" && value.startsWith("/super-admin") && !value.startsWith("//")) {
    return value;
  }
  return fallback;
}

function fail(path: string, message: string): never {
  redirect(`${path}?notif=${encodeURIComponent(message)}&kind=error`);
}
function success(path: string, message: string): never {
  redirect(`${path}?notif=${encodeURIComponent(message)}&kind=success`);
}

export async function updatePlatformSettingsAction(formData: FormData): Promise<void> {
  const path = "/super-admin/settings";
  try {
    const session = await requireSuperAdmin();
    const parsed = platformSettingsSchema.safeParse({
      trialDays: formData.get("trialDays"),
      graceDays: formData.get("graceDays"),
      bonusDays: formData.get("bonusDays"),
      bonusEnabled: formData.get("bonusEnabled"),
      salesWhatsapp: formData.get("salesWhatsapp"),
      supportEmail: formData.get("supportEmail"),
      maintenanceMode: formData.get("maintenanceMode"),
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));

    const admin = createAdminClient();
    const { error } = await admin
      .from("platform_settings")
      .update({
        trial_days: parsed.data.trialDays,
        grace_days: parsed.data.graceDays,
        bonus_days: parsed.data.bonusDays,
        bonus_enabled: parsed.data.bonusEnabled,
        sales_whatsapp: parsed.data.salesWhatsapp || null,
        support_email: parsed.data.supportEmail || null,
        maintenance_mode: parsed.data.maintenanceMode,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    if (error) fail(path, "Pengaturan platform gagal disimpan.");

    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.settings_updated",
      targetType: "platform_settings",
      targetId: "1",
      metadata: {
        trial_days: parsed.data.trialDays,
        grace_days: parsed.data.graceDays,
        bonus_days: parsed.data.bonusDays,
        maintenance_mode: parsed.data.maintenanceMode,
      },
    });
    revalidatePath("/super-admin/settings");
    revalidatePath("/pricing");
    success(path, "Pengaturan platform disimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] settings gagal:", error instanceof Error ? error.message : "unknown");
    fail(path, "Pengaturan platform gagal disimpan.");
  }
}

export async function activateLicenseAction(formData: FormData): Promise<void> {
  const tenantId = String(formData.get("tenantId") ?? "");
  const path = safeReturn(formData.get("returnTo"), tenantId ? `/super-admin/tenants/${tenantId}` : "/super-admin/tenants");
  try {
    const session = await requireSuperAdmin();
    const parsed = licenseActivationSchema.safeParse({
      tenantId,
      planId: formData.get("planId"),
      startDate: formData.get("startDate"),
      months: formData.get("months"),
      amountIdr: formData.get("amountIdr"),
      paymentReference: formData.get("paymentReference"),
      note: formData.get("note"),
      applyBonus: formData.get("applyBonus"),
      promotionId: formData.get("promotionId"),
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));

    const admin = createAdminClient();
    const [{ data: tenant }, { data: plan }, { data: settings }, { data: priorBonus }] = await Promise.all([
      admin.from("tenants").select("id, name, status").eq("id", tenantId).maybeSingle(),
      admin.from("plans").select("id, name, is_active").eq("id", parsed.data.planId).maybeSingle(),
      admin.from("platform_settings").select("bonus_enabled, bonus_days").eq("id", 1).maybeSingle(),
      admin.from("licenses").select("id").eq("tenant_id", tenantId).gt("bonus_days", 0).limit(1).maybeSingle(),
    ]);
    if (!tenant) fail(path, "Tenant tidak ditemukan.");
    if (!plan || !plan.is_active) fail(path, "Paket tidak aktif.");
    if (tenant.status === "blocked" || tenant.status === "closed") {
      fail(path, "Tenant diblokir/ditutup. Aktifkan kembali sebelum lisensi baru.");
    }

    let promotion: {
      id: string;
      code: string;
      bonus_days: number;
      starts_at: string;
      ends_at: string | null;
      is_active: boolean;
      max_redemptions: number | null;
      redemption_count: number;
    } | null = null;
    if (parsed.data.promotionId) {
      const { data } = await admin
        .from("promotions")
        .select("id, code, bonus_days, starts_at, ends_at, is_active, max_redemptions, redemption_count")
        .eq("id", parsed.data.promotionId)
        .maybeSingle();
      promotion = data;
      const now = Date.now();
      if (!promotion || !promotion.is_active) fail(path, "Promosi tidak aktif.");
      if (new Date(promotion.starts_at).getTime() > now) fail(path, "Promosi belum dimulai.");
      if (promotion.ends_at && new Date(promotion.ends_at).getTime() < now) {
        fail(path, "Promosi sudah berakhir.");
      }
      if (
        promotion.max_redemptions !== null &&
        promotion.redemption_count >= promotion.max_redemptions
      ) {
        fail(path, "Kuota promosi sudah habis.");
      }
    }

    const bonusDays = promotion
      ? Number(promotion.bonus_days)
      : parsed.data.applyBonus && settings?.bonus_enabled
        ? Number(settings.bonus_days ?? 0)
        : 0;
    if (bonusDays > 0 && priorBonus) {
      fail(path, "Bonus pembelian sudah pernah diberikan untuk tenant ini.");
    }

    const { error } = await admin.rpc("activate_license", {
      p_tenant_id: parsed.data.tenantId,
      p_plan_id: parsed.data.planId,
      p_actor_user_id: session.user.id,
      p_start_date: parsed.data.startDate,
      p_months: parsed.data.months,
      p_amount_idr: parsed.data.amountIdr,
      p_bonus_days: bonusDays,
      p_promotion_id: promotion?.id ?? null,
      p_payment_reference: parsed.data.paymentReference ?? null,
      p_note: parsed.data.note ?? null,
    });
    if (error) {
      console.error("[platform] activate license gagal:", error.message);
      const message =
        error.code === "23505" && bonusDays > 0
          ? "Bonus pembelian sudah pernah diberikan untuk tenant ini."
          : error.message.includes("PROMOTION_ALREADY_REDEEMED")
            ? "Promosi sudah pernah dipakai tenant ini."
            : "Aktivasi lisensi gagal.";
      fail(path, message);
    }

    revalidatePath("/super-admin");
    revalidatePath("/super-admin/tenants");
    revalidatePath(`/super-admin/tenants/${tenantId}`);
    revalidatePath("/super-admin/licenses");
    revalidatePath("/super-admin/finance");
    revalidatePath("/super-admin/promotions");
    success(
      path,
      `Lisensi ${plan.name} aktif untuk ${tenant.name}${
        bonusDays
          ? ` (+${bonusDays} hari bonus${promotion ? ` · ${promotion.code}` : ""})`
          : ""
      }.`,
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] activate license error:", error instanceof Error ? error.message : "unknown");
    fail(path, "Aktivasi lisensi gagal.");
  }
}

export async function updateTenantStatusAction(formData: FormData): Promise<void> {
  const path = safeReturn(formData.get("returnTo"), "/super-admin/tenants");
  const parsed = tenantStatusActionSchema.safeParse({
    tenantId: formData.get("tenantId"),
    action: formData.get("action"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  const session = await requireSuperAdmin();
  const admin = createAdminClient();
  const { data: tenant } = await admin
    .from("tenants")
    .select("id, name, status")
    .eq("id", parsed.data.tenantId)
    .maybeSingle();
  if (!tenant) fail(path, "Tenant tidak ditemukan.");

  const status =
    parsed.data.action === "reactivate"
      ? "active"
      : parsed.data.action === "suspend"
        ? "suspended"
        : parsed.data.action === "block"
          ? "blocked"
          : "read_only";
  const { error } = await admin
    .from("tenants")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", tenant.id);
  if (error) fail(path, "Status tenant gagal diubah.");

  await writeAuditLog({
    actorUserId: session.user.id,
    tenantId: tenant.id,
    action: "tenant.status_changed",
    targetType: "tenant",
    targetId: tenant.id,
    reason: parsed.data.reason,
    metadata: { from: tenant.status, to: status },
  });
  revalidatePath("/super-admin");
  revalidatePath("/super-admin/tenants");
  revalidatePath(`/super-admin/tenants/${tenant.id}`);
  success(path, `Status ${tenant.name}: ${status}.`);
}

export async function savePlanAction(formData: FormData): Promise<void> {
  const path = "/super-admin/plans";
  try {
    const session = await requireSuperAdmin();
    const optionalNumber = (name: string) => {
      const value = formData.get(name);
      return value === null || value === "" ? undefined : value;
    };
    const parsed = planSchema.safeParse({
      id: formData.get("id"),
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description"),
      priceIdr: formData.get("priceIdr"),
      durationDays: formData.get("durationDays"),
      trialDays: formData.get("trialDays"),
      maxBranches: optionalNumber("maxBranches"),
      maxCashiers: optionalNumber("maxCashiers"),
      maxProducts: optionalNumber("maxProducts"),
      isActive: formData.get("isActive"),
      isPublic: formData.get("isPublic"),
      sortOrder: formData.get("sortOrder") ?? 0,
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));

    const admin = createAdminClient();
    const values = {
      code: parsed.data.code,
      name: parsed.data.name,
      description: parsed.data.description || null,
      price_idr: parsed.data.priceIdr,
      duration_days: parsed.data.durationDays,
      trial_days: parsed.data.trialDays,
      max_branches: parsed.data.maxBranches ?? null,
      max_cashiers: parsed.data.maxCashiers ?? null,
      max_products: parsed.data.maxProducts ?? null,
      is_active: parsed.data.isActive,
      is_public: parsed.data.isPublic,
      sort_order: parsed.data.sortOrder,
      updated_at: new Date().toISOString(),
    };
    const { error } = parsed.data.id
      ? await admin.from("plans").update(values).eq("id", parsed.data.id)
      : await admin.from("plans").insert(values);
    if (error) {
      fail(path, error.code === "23505" ? "Kode paket sudah dipakai." : "Paket gagal disimpan.");
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      action: parsed.data.id ? "plan.updated" : "plan.created",
      targetType: "plan",
      targetId: parsed.data.id,
      metadata: { code: parsed.data.code, price_idr: parsed.data.priceIdr, is_active: parsed.data.isActive },
    });
    revalidatePath("/super-admin/plans");
    revalidatePath("/pricing");
    success(path, "Paket disimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] plan gagal:", error instanceof Error ? error.message : "unknown");
    fail(path, "Paket gagal disimpan.");
  }
}

export async function savePromotionAction(formData: FormData): Promise<void> {
  const path = "/super-admin/promotions";
  try {
    const session = await requireSuperAdmin();
    const parsed = promotionSchema.safeParse({
      id: formData.get("id"),
      code: formData.get("code"),
      name: formData.get("name"),
      bonusDays: formData.get("bonusDays"),
      startsOn: formData.get("startsOn"),
      endsOn: formData.get("endsOn"),
      isActive: formData.get("isActive"),
      maxRedemptions: formData.get("maxRedemptions") ?? 0,
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));

    const startsAt = new Date(`${parsed.data.startsOn}T00:00:00+07:00`).toISOString();
    const endsAt = parsed.data.endsOn
      ? new Date(`${parsed.data.endsOn}T23:59:59+07:00`).toISOString()
      : null;
    const values = {
      code: parsed.data.code,
      name: parsed.data.name,
      bonus_days: parsed.data.bonusDays,
      starts_at: startsAt,
      ends_at: endsAt,
      is_active: parsed.data.isActive,
      max_redemptions: parsed.data.maxRedemptions > 0 ? parsed.data.maxRedemptions : null,
    };

    const admin = createAdminClient();
    const { data: saved, error } = parsed.data.id
      ? await admin.from("promotions").update(values).eq("id", parsed.data.id).select("id").single()
      : await admin.from("promotions").insert(values).select("id").single();
    if (error || !saved) {
      fail(path, error?.code === "23505" ? "Kode promosi sudah dipakai." : "Promosi gagal disimpan.");
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      action: parsed.data.id ? "promotion.updated" : "promotion.created",
      targetType: "promotion",
      targetId: saved.id,
      metadata: {
        code: parsed.data.code,
        bonus_days: parsed.data.bonusDays,
        is_active: parsed.data.isActive,
        max_redemptions: values.max_redemptions,
      },
    });
    revalidatePath("/super-admin/promotions");
    revalidatePath("/super-admin/tenants");
    success(path, "Promosi disimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] promotion gagal:", error instanceof Error ? error.message : "unknown");
    fail(path, "Promosi gagal disimpan.");
  }
}

export async function recordPlatformExpenseAction(formData: FormData): Promise<void> {
  const path = "/super-admin/finance";
  try {
    const session = await requireSuperAdmin();
    const parsed = platformExpenseSchema.safeParse({
      category: formData.get("category"),
      amountIdr: formData.get("amountIdr"),
      description: formData.get("description"),
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));
    const admin = createAdminClient();
    const { error } = await admin.from("platform_finance_entries").insert({
      entry_type: "expense",
      category: parsed.data.category,
      amount_idr: parsed.data.amountIdr,
      description: parsed.data.description || null,
      idempotency_key: `platform-expense:${session.user.id}:${crypto.randomUUID()}`,
      created_by: session.user.id,
    });
    if (error) fail(path, "Pengeluaran platform gagal disimpan.");
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.expense_recorded",
      targetType: "platform_finance",
      metadata: { category: parsed.data.category, amount_idr: parsed.data.amountIdr },
    });
    revalidatePath("/super-admin/finance");
    success(path, "Pengeluaran platform dicatat.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] expense gagal:", error instanceof Error ? error.message : "unknown");
    fail(path, "Pengeluaran platform gagal disimpan.");
  }
}

export async function createPlatformBroadcastAction(formData: FormData): Promise<void> {
  const path = "/super-admin/broadcasts";
  try {
    const session = await requireSuperAdmin();
    const parsed = broadcastSchema.safeParse({
      title: formData.get("title"),
      body: formData.get("body"),
      severity: formData.get("severity"),
      tenantId: formData.get("tenantId"),
      expiresOn: formData.get("expiresOn"),
    });
    if (!parsed.success) fail(path, firstIssue(parsed.error));

    const admin = createAdminClient();
    if (parsed.data.tenantId) {
      const { data: tenant } = await admin
        .from("tenants")
        .select("id")
        .eq("id", parsed.data.tenantId)
        .maybeSingle();
      if (!tenant) fail(path, "Tenant tujuan tidak ditemukan.");
    }

    const { data, error } = await admin
      .from("broadcasts")
      .insert({
        scope: "platform",
        tenant_id: parsed.data.tenantId ?? null,
        audience: "tenant_admins",
        title: parsed.data.title,
        body: parsed.data.body,
        severity: parsed.data.severity,
        expires_at: parsed.data.expiresOn
          ? new Date(`${parsed.data.expiresOn}T23:59:59+07:00`).toISOString()
          : null,
        created_by: session.user.id,
      })
      .select("id")
      .single();
    if (error || !data) {
      console.error("[platform] broadcast gagal:", error?.message ?? "unknown");
      fail(path, "Pengumuman gagal dikirim.");
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      tenantId: parsed.data.tenantId ?? null,
      action: "broadcast.sent",
      targetType: "broadcast",
      targetId: data.id,
      metadata: {
        scope: "platform",
        audience: "tenant_admins",
        tenant_targeted: Boolean(parsed.data.tenantId),
        severity: parsed.data.severity,
      },
    });
    revalidatePath(path);
    revalidatePath("/broadcasts");
    revalidatePath("/dashboard");
    success(path, "Pengumuman platform dikirim ke admin toko.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[platform] broadcast gagal:", error instanceof Error ? error.message : "unknown");
    fail(path, "Pengumuman gagal dikirim.");
  }
}
