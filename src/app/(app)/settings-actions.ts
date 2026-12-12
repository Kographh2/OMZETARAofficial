"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { requireWritableTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import { customizationSchema, firstIssue, tenantSettingsSchema } from "@/lib/validation";
import { CURATED_GOOGLE_FONTS, STORAGE_BUCKET } from "@/lib/config";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import {
  UPLOAD_RULES,
  normalizeFontFamily,
  validateFileSignature,
  validateUploadFile,
} from "@/lib/storage";

function fail(message: string): never {
  redirect(`/settings?notif=${encodeURIComponent(message)}&kind=error`);
}

function success(message: string): never {
  redirect(`/settings?notif=${encodeURIComponent(message)}&kind=success`);
}

export async function saveTenantSettingsAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = tenantSettingsSchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description"),
      taxEnabled: formData.get("taxEnabled"),
      taxName: formData.get("taxName") ?? "Pajak",
      taxPercent: formData.get("taxPercent") ?? 0,
      serviceChargeEnabled: formData.get("serviceChargeEnabled"),
      serviceChargeMode: formData.get("serviceChargeMode") ?? "percent",
      serviceChargeValue: formData.get("serviceChargeValue") ?? 0,
      serviceChargePercent: formData.get("serviceChargePercent") ?? 0,
      minOrderIdr: formData.get("minOrderIdr") ?? 0,
      acceptOrders: formData.get("acceptOrders"),
      orderingEnabled: formData.get("orderingEnabled"),
      openDays: formData.getAll("openDays").map(Number),
      openTime: formData.get("openTime"),
      closeTime: formData.get("closeTime"),
      allowDineIn: formData.get("allowDineIn"),
      allowTakeaway: formData.get("allowTakeaway"),
      allowPickup: formData.get("allowPickup"),
      customerNameRequired: formData.get("customerNameRequired"),
      customerPhoneRequired: formData.get("customerPhoneRequired"),
      customerNotesEnabled: formData.get("customerNotesEnabled"),
      cashierCanDiscount: formData.get("cashierCanDiscount"),
      cashOrdersEnabled: formData.get("cashOrdersEnabled"),
      cashGeofenceRadiusM: formData.get("cashGeofenceRadiusM") ?? 400,
      customerDisplayEnabled: formData.get("customerDisplayEnabled"),
      receiptFooter: formData.get("receiptFooter"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    const supabase = await createServerSupabase();
    const { error: tenantError } = await supabase
      .from("tenants")
      .update({
        name: parsed.data.name,
        description: parsed.data.description || null,
        ordering_enabled: parsed.data.orderingEnabled,
        updated_at: new Date().toISOString(),
      })
      .eq("id", context.tenant.id);
    if (tenantError) fail("Pengaturan toko gagal disimpan.");

    const { error: settingsError } = await supabase
      .from("tenant_settings")
      .upsert({
        tenant_id: context.tenant.id,
        tax_enabled: parsed.data.taxEnabled,
        tax_name: parsed.data.taxName,
        tax_percent: parsed.data.taxPercent,
        tax_inclusive: false,
        service_charge_enabled: parsed.data.serviceChargeEnabled,
        service_charge_mode: parsed.data.serviceChargeMode,
        service_charge_value: parsed.data.serviceChargeValue,
        service_charge_percent:
          parsed.data.serviceChargeMode === "amount"
            ? 0
            : parsed.data.serviceChargeValue,
        min_order_idr: parsed.data.minOrderIdr,
        accept_orders: parsed.data.acceptOrders,
        open_days: [...new Set(parsed.data.openDays)].sort((a, b) => a - b),
        open_time: parsed.data.openTime,
        close_time: parsed.data.closeTime,
        allow_dine_in: parsed.data.allowDineIn,
        allow_takeaway: parsed.data.allowTakeaway,
        allow_pickup: parsed.data.allowPickup,
        customer_name_required: parsed.data.customerNameRequired,
        customer_phone_required: parsed.data.customerPhoneRequired,
        customer_notes_enabled: parsed.data.customerNotesEnabled,
        cashier_can_discount: parsed.data.cashierCanDiscount,
        cash_orders_enabled: parsed.data.cashOrdersEnabled,
        cash_geofence_radius_m: parsed.data.cashGeofenceRadiusM,
        customer_display_enabled: parsed.data.customerDisplayEnabled,
        receipt_footer: parsed.data.receiptFooter || null,
        updated_at: new Date().toISOString(),
      });
    if (settingsError) fail("Pengaturan operasional gagal disimpan.");

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "tenant.settings_updated",
      targetType: "tenant",
      targetId: context.tenant.id,
      metadata: {
        ordering_enabled: parsed.data.orderingEnabled,
        accept_orders: parsed.data.acceptOrders,
        cash_orders_enabled: parsed.data.cashOrdersEnabled,
        cash_geofence_radius_m: parsed.data.cashGeofenceRadiusM,
        customer_display_enabled: parsed.data.customerDisplayEnabled,
        tax_enabled: parsed.data.taxEnabled,
        tax_name: parsed.data.taxName,
        tax_percent: parsed.data.taxPercent,
        service_charge_enabled: parsed.data.serviceChargeEnabled,
        service_charge_mode: parsed.data.serviceChargeMode,
        service_charge_value: parsed.data.serviceChargeValue,
      },
    });

    revalidatePath("/settings");
    revalidatePath("/pos");
    revalidatePath(`/order/${context.tenant.slug}`);
    revalidatePath("/", "layout");
    success("Pengaturan toko disimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[settings] gagal:", error instanceof Error ? error.message : "unknown");
    fail("Pengaturan gagal disimpan.");
  }
}

const storeLocationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracyM: z.number().finite().min(0).max(1000),
});

export interface StoreLocationState {
  ok: boolean;
  message: string;
}

export async function saveStoreLocationAction(input: {
  latitude: number;
  longitude: number;
  accuracyM: number;
}): Promise<StoreLocationState> {
  try {
    const context = await requireWritableTenantAdmin();
    const requestHeaders = await headers();
    const limited = rateLimit(
      requestKeyFromHeaders(requestHeaders, `store-location:${context.tenant.id}`),
      12,
      10 * 60_000,
    );
    if (!limited.ok) {
      return { ok: false, message: "Terlalu banyak pembaruan lokasi. Coba lagi nanti." };
    }

    const parsed = storeLocationSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Koordinat lokasi tidak valid." };
    }
    if (parsed.data.accuracyM > 300) {
      return { ok: false, message: "Akurasi lokasi terlalu rendah. Coba di area terbuka." };
    }

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("tenant_settings")
      .update({
        store_latitude: parsed.data.latitude,
        store_longitude: parsed.data.longitude,
        store_location_accuracy_m: parsed.data.accuracyM,
        store_location_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("tenant_id", context.tenant.id)
      .select("tenant_id")
      .maybeSingle();
    if (error) {
      console.error("[location] gagal menyimpan lokasi toko:", error.message);
      return { ok: false, message: "Lokasi toko gagal disimpan." };
    }
    if (!updated) {
      return { ok: false, message: "Pengaturan toko belum tersedia. Muat ulang halaman." };
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "tenant.store_location_updated",
      targetType: "tenant",
      targetId: context.tenant.id,
      metadata: { accuracy_m: parsed.data.accuracyM },
    });

    revalidatePath("/pos");
    revalidatePath("/settings");
    revalidatePath(`/order/${context.tenant.slug}`);
    return { ok: true, message: "Lokasi toko diperbarui." };
  } catch (error) {
    console.error("[location] gagal:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Lokasi toko gagal disimpan." };
  }
}

async function uploadAsset(
  tenantId: string,
  file: File,
  kind: "logo" | "banner" | "font",
): Promise<{ path: string; extension: string } | { error: string }> {
  const rule = UPLOAD_RULES[kind];
  const validation = validateUploadFile(file, rule);
  if (!validation.ok) return { error: validation.error };
  const signature = await validateFileSignature(file, rule);
  if (!signature.ok) return { error: signature.error };

  const supabase = await createServerSupabase();
  const path = `tenants/${tenantId}/${kind}/${crypto.randomUUID()}.${validation.extension}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) return { error: "Berkas gagal diunggah." };
  return { path, extension: validation.extension };
}

export async function saveCustomizationAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = customizationSchema.safeParse({
      primaryColor: formData.get("primaryColor"),
      accentColor: formData.get("accentColor"),
      fontMode: formData.get("fontMode"),
      fontFamily: formData.get("fontFamily"),
      customFontLicenseConfirmed: formData.get("customFontLicenseConfirmed"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    if (
      parsed.data.fontMode === "google" &&
      !CURATED_GOOGLE_FONTS.some((font) => font.family === parsed.data.fontFamily)
    ) {
      fail("Font Google harus dipilih dari daftar.");
    }
    if (parsed.data.fontMode === "custom" && !parsed.data.customFontLicenseConfirmed) {
      fail("Konfirmasi lisensi font wajib dicentang untuk font unggahan.");
    }

    const existing = context.customization;
    let logoPath = existing?.logo_path ?? null;
    let bannerPath = existing?.banner_path ?? null;
    let fontPath = existing?.font_path ?? null;

    const logo = formData.get("logo");
    if (logo instanceof File && logo.size > 0) {
      const upload = await uploadAsset(context.tenant.id, logo, "logo");
      if ("error" in upload) fail(upload.error);
      logoPath = upload.path;
    }
    const banner = formData.get("banner");
    if (banner instanceof File && banner.size > 0) {
      const upload = await uploadAsset(context.tenant.id, banner, "banner");
      if ("error" in upload) fail(upload.error);
      bannerPath = upload.path;
    }
    if (formData.get("removeLogo") === "on") logoPath = null;
    if (formData.get("removeBanner") === "on") bannerPath = null;

    if (parsed.data.fontMode === "custom") {
      const font = formData.get("fontFile");
      if (font instanceof File && font.size > 0) {
        const upload = await uploadAsset(context.tenant.id, font, "font");
        if ("error" in upload) fail(upload.error);
        fontPath = upload.path;
      }
      if (!fontPath) fail("Unggah berkas font kustom terlebih dahulu.");
    }

    const supabase = await createServerSupabase();
    const { error } = await supabase.from("store_customizations").upsert({
      tenant_id: context.tenant.id,
      logo_path: logoPath,
      banner_path: bannerPath,
      primary_color: parsed.data.primaryColor.toUpperCase(),
      accent_color: parsed.data.accentColor.toUpperCase(),
      font_mode: parsed.data.fontMode,
      font_family:
        parsed.data.fontMode === "default"
          ? null
          : normalizeFontFamily(parsed.data.fontFamily) ??
            (parsed.data.fontMode === "google" ? "Plus Jakarta Sans" : "Omzetara Custom"),
      font_path: parsed.data.fontMode === "custom" ? fontPath : null,
      custom_font_license_confirmed: parsed.data.customFontLicenseConfirmed,
      updated_at: new Date().toISOString(),
    });
    if (error) fail("Tampilan toko gagal disimpan.");

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "storefront.customization_updated",
      targetType: "store_customization",
      targetId: context.tenant.id,
      metadata: {
        font_mode: parsed.data.fontMode,
        primary_color: parsed.data.primaryColor,
        has_logo: Boolean(logoPath),
        has_banner: Boolean(bannerPath),
      },
    });

    revalidatePath("/settings");
    revalidatePath(`/order/${context.tenant.slug}`);
    revalidatePath("/", "layout");
    success("Tampilan toko disimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[settings] customization gagal:", error instanceof Error ? error.message : "unknown");
    fail("Tampilan toko gagal disimpan.");
  }
}
