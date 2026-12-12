"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { requireTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";

export type HppState = { ok: boolean; message: string };

const hppItemSchema = z.object({
  name: z.string().trim().min(1, "Nama bahan baku wajib diisi.").max(120),
  unit: z.string().trim().min(1, "Satuan wajib diisi.").max(30),
  quantity: z.coerce.number().min(0).max(1_000_000),
  unitPriceIdr: z.coerce.number().int().min(0).max(1_000_000_000),
  rawMaterialId: z.string().uuid().nullable().optional(),
});

const hppCalculationSchema = z.object({
  calculationId: z.string().uuid().nullable(),
  productId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, "Nama kalkulasi wajib diisi.").max(120),
  yieldQuantity: z.coerce.number().positive("Jumlah hasil produksi harus lebih dari nol.").max(1_000_000),
  packagingCostIdr: z.coerce.number().int().min(0).max(1_000_000_000),
  extraProductionCostIdr: z.coerce.number().int().min(0).max(1_000_000_000),
  targetMarginPercent: z.coerce.number().min(0).max(99.99),
  salePriceIdr: z.coerce.number().int().min(0).nullable().optional(),
  items: z.array(hppItemSchema).max(100),
});

export async function saveCalculationAction(input: unknown): Promise<HppState> {
  try {
    const context = await requireTenantAdmin();
    const parsed = hppCalculationSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Data HPP tidak valid." };

    const data = parsed.data;
    const admin = createAdminClient();
    let calculationId = data.calculationId;

    if (calculationId) {
      const { data: existing, error: existingError } = await admin
        .from("hpp_calculations")
        .select("id")
        .eq("id", calculationId)
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (existingError) return { ok: false, message: "Kalkulasi HPP gagal dimuat." };
      if (!existing) return { ok: false, message: "Kalkulasi tidak ditemukan." };
    } else {
      const { data: inserted, error: insertError } = await admin
        .from("hpp_calculations")
        .insert({
          tenant_id: context.tenant.id,
          product_id: data.productId ?? null,
          name: data.name,
          yield_quantity: data.yieldQuantity,
          packaging_cost_idr: data.packagingCostIdr,
          extra_production_cost_idr: data.extraProductionCostIdr,
          target_margin_percent: data.targetMarginPercent,
          sale_price_idr: data.salePriceIdr ?? null,
          created_by: context.user.id,
        })
        .select("id")
        .single();
      if (insertError || !inserted) return { ok: false, message: "Kalkulasi HPP gagal disimpan." };
      calculationId = inserted.id;
    }

    const { error: updateError } = await admin.from("hpp_calculations").update({
      product_id: data.productId ?? null,
      name: data.name,
      yield_quantity: data.yieldQuantity,
      packaging_cost_idr: data.packagingCostIdr,
      extra_production_cost_idr: data.extraProductionCostIdr,
      target_margin_percent: data.targetMarginPercent,
      sale_price_idr: data.salePriceIdr ?? null,
      last_calculated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", calculationId).eq("tenant_id", context.tenant.id);

    if (updateError) return { ok: false, message: "Kalkulasi HPP gagal disimpan." };

    const { error: deleteItemsError } = await admin
      .from("hpp_calculation_items")
      .delete()
      .eq("calculation_id", calculationId)
      .eq("tenant_id", context.tenant.id);
    if (deleteItemsError) return { ok: false, message: "Item HPP gagal disimpan." };

    const rows = data.items.map((item) => ({
      tenant_id: context.tenant.id,
      calculation_id: calculationId,
      raw_material_id: item.rawMaterialId ?? null,
      name: item.name,
      unit: item.unit,
      quantity: item.quantity,
      unit_price_idr: item.unitPriceIdr,
      price_source: item.rawMaterialId ? "raw_material_price" : "manual",
    }));

    if (rows.length > 0) {
      const { error: itemsError } = await admin.from("hpp_calculation_items").insert(rows);
      if (itemsError) return { ok: false, message: "Item HPP gagal disimpan." };
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "hpp.calculation_saved",
      targetType: "hpp_calculation",
      targetId: calculationId,
      metadata: { item_count: rows.length, name: data.name },
    });

    revalidatePath("/settings/hpp");
    revalidatePath(`/settings/hpp/${calculationId}`);
    return { ok: true, message: "Kalkulasi HPP disimpan." };
  } catch (error) {
    console.error("[hpp] gagal menyimpan:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Kalkulasi HPP gagal disimpan." };
  }
}

export async function saveMaterialAction(input: {
  materialId: string | null;
  name: string;
  unit: string;
  priceIdr: number;
}): Promise<HppState> {
  try {
    const context = await requireTenantAdmin();
    const name = input.name.trim();
    const unit = input.unit.trim();
    if (name.length < 1 || name.length > 120) return { ok: false, message: "Nama bahan baku tidak valid." };
    if (unit.length < 1 || unit.length > 30) return { ok: false, message: "Satuan tidak valid." };
    if (!Number.isFinite(input.priceIdr) || input.priceIdr < 0) return { ok: false, message: "Harga pembelian tidak valid." };

    const admin = createAdminClient();
    let materialId = input.materialId;

    if (materialId) {
      const { data: existing } = await admin
        .from("raw_materials")
        .select("id")
        .eq("id", materialId)
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (!existing) return { ok: false, message: "Bahan baku tidak ditemukan." };
      const { error } = await admin.from("raw_materials").update({ name, unit }).eq("id", materialId).eq("tenant_id", context.tenant.id);
      if (error) return { ok: false, message: "Bahan baku gagal disimpan." };
    } else {
      const { data: inserted, error } = await admin
        .from("raw_materials")
        .insert({ tenant_id: context.tenant.id, name, unit })
        .select("id")
        .single();
      if (error || !inserted) return { ok: false, message: "Bahan baku gagal disimpan." };
      materialId = inserted.id;
    }

    const { error: priceError } = await admin.from("raw_material_prices").insert({
      tenant_id: context.tenant.id,
      raw_material_id: materialId,
      price_idr: Math.round(input.priceIdr),
      unit,
    });
    if (priceError) return { ok: false, message: "Riwayat harga bahan baku gagal disimpan." };

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "hpp.raw_material_price_saved",
      targetType: "raw_material",
      targetId: materialId,
      metadata: { name, unit, price_idr: Math.round(input.priceIdr) },
    });

    revalidatePath("/settings/hpp");
    return { ok: true, message: "Bahan baku dan harga disimpan." };
  } catch (error) {
    console.error("[hpp] gagal menyimpan bahan:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Bahan baku gagal disimpan." };
  }
}

export async function recalculateCalculationAction(calculationId: string): Promise<HppState> {
  try {
    const context = await requireTenantAdmin();
    const admin = createAdminClient();

    const { data: items, error: itemsError } = await admin
      .from("hpp_calculation_items")
      .select("id, raw_material_id, unit")
      .eq("calculation_id", calculationId)
      .eq("tenant_id", context.tenant.id);
    if (itemsError) return { ok: false, message: "Item HPP gagal dimuat." };

    let updated = 0;
    for (const item of items ?? []) {
      if (!item.raw_material_id) continue;
      const { data: latest } = await admin
        .from("raw_material_prices")
        .select("price_idr, unit")
        .eq("tenant_id", context.tenant.id)
        .eq("raw_material_id", item.raw_material_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!latest) continue;
      const { error } = await admin
        .from("hpp_calculation_items")
        .update({ unit_price_idr: latest.price_idr, unit: latest.unit })
        .eq("id", item.id)
        .eq("tenant_id", context.tenant.id);
      if (!error) updated += 1;
    }

    await admin
      .from("hpp_calculations")
      .update({ last_calculated_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", calculationId)
      .eq("tenant_id", context.tenant.id);

    revalidatePath(`/settings/hpp/${calculationId}`);
    return { ok: true, message: `HPP dihitung ulang dari ${updated} harga bahan baku terbaru.` };
  } catch (error) {
    console.error("[hpp] gagal menghitung ulang:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Perhitungan ulang HPP gagal." };
  }
}

export async function deleteCalculationAction(calculationId: string): Promise<HppState> {
  try {
    const context = await requireTenantAdmin();
    const admin = createAdminClient();
    const { error } = await admin
      .from("hpp_calculations")
      .delete()
      .eq("id", calculationId)
      .eq("tenant_id", context.tenant.id);
    if (error) return { ok: false, message: "Kalkulasi HPP gagal dihapus." };
    revalidatePath("/settings/hpp");
    return { ok: true, message: "Kalkulasi HPP dihapus." };
  } catch (error) {
    console.error("[hpp] gagal menghapus:", error instanceof Error ? error.message : "unknown");
    return { ok: false, message: "Kalkulasi HPP gagal dihapus." };
  }
}


