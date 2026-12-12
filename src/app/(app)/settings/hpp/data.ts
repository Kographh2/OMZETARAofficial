import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantAdmin } from "@/lib/tenant";
import { calculateHpp } from "@/lib/hpp/calculations";
import type { HppInitial, HppOption } from "./calculation-form";

export type HppCalculationSummary = {
  id: string;
  name: string;
  productName: string | null;
  yieldQuantity: number;
  hppPerUnitIdr: number;
  recommendedPriceIdr: number | null;
  updatedAt: string;
};

export async function loadHppData(calculationId?: string | null) {
  const context = await requireTenantAdmin();
  const supabase = await createServerSupabase();

  const [materialsRes, pricesRes, productsRes, calculationsRes] = await Promise.all([
    supabase.from("raw_materials").select("id, name, unit").eq("tenant_id", context.tenant.id).order("name"),
    supabase.from("raw_material_prices").select("raw_material_id, price_idr, unit, created_at").eq("tenant_id", context.tenant.id).order("created_at", { ascending: false }),
    supabase.from("products").select("id, name, price_idr").eq("tenant_id", context.tenant.id).order("name"),
    supabase
      .from("hpp_calculations")
      .select("id, name, product_id, yield_quantity, packaging_cost_idr, extra_production_cost_idr, target_margin_percent, sale_price_idr, status, updated_at")
      .eq("tenant_id", context.tenant.id)
      .order("updated_at", { ascending: false }),
  ]);

  const materials: HppOption[] = (materialsRes.data ?? []).map((material) => {
    const latest = (pricesRes.data ?? []).find(
      (price) => price.raw_material_id === material.id,
    );
    return {
      id: material.id,
      name: material.name,
      unit: material.unit,
      latestPriceIdr: latest ? Number(latest.price_idr) : null,
    };
  });

  const products = (productsRes.data ?? []).map((product) => ({
    id: product.id,
    name: product.name,
    price_idr: Number(product.price_idr),
  }));

  const activeCalculations = (calculationsRes.data ?? []).filter(
    (calculation) => calculation.status === "active",
  );
  const calculationIds = activeCalculations.map((calculation) => calculation.id);

  const itemsByCalculation = new Map<string, unknown[]>();
  if (calculationIds.length > 0) {
    const { data: items } = await supabase
      .from("hpp_calculation_items")
      .select("id, name, unit, quantity, unit_price_idr, raw_material_id, calculation_id")
      .eq("tenant_id", context.tenant.id)
      .in("calculation_id", calculationIds);
    for (const item of items ?? []) {
      const key = String(item.calculation_id ?? "");
      const current = itemsByCalculation.get(key) ?? [];
      current.push(item);
      itemsByCalculation.set(key, current);
    }
  }

  let initial: HppInitial | null = null;
  if (calculationId) {
    const { data: calculation } = await supabase
      .from("hpp_calculations")
      .select("id, name, product_id, yield_quantity, packaging_cost_idr, extra_production_cost_idr, target_margin_percent, sale_price_idr, status")
      .eq("id", calculationId)
      .eq("tenant_id", context.tenant.id)
      .maybeSingle();

    if (calculation) {
      const { data: items } = await supabase
        .from("hpp_calculation_items")
        .select("id, name, unit, quantity, unit_price_idr, raw_material_id")
        .eq("calculation_id", calculation.id)
        .eq("tenant_id", context.tenant.id);

      initial = {
        id: calculation.id,
        name: calculation.name,
        productId: calculation.product_id,
        yieldQuantity: Number(calculation.yield_quantity),
        packagingCostIdr: Number(calculation.packaging_cost_idr),
        extraProductionCostIdr: Number(calculation.extra_production_cost_idr),
        targetMarginPercent: Number(calculation.target_margin_percent),
        salePriceIdr: calculation.sale_price_idr == null ? null : Number(calculation.sale_price_idr),
        items: (items ?? []).map((item) => ({
          id: item.id,
          name: item.name,
          unit: item.unit,
          quantity: Number(item.quantity),
          unitPriceIdr: Number(item.unit_price_idr),
          rawMaterialId: item.raw_material_id,
        })),
      };
    }
  }

  const calculations: HppCalculationSummary[] = activeCalculations.map((calculation) => {
    const rows = (itemsByCalculation.get(calculation.id) ?? []) as {
      name: string;
      unit: string;
      quantity: number;
      unit_price_idr: number;
      raw_material_id: string | null;
    }[];
    const result = calculateHpp({
      name: calculation.name,
      yieldQuantity: Number(calculation.yield_quantity),
      packagingCostIdr: Number(calculation.packaging_cost_idr),
      extraProductionCostIdr: Number(calculation.extra_production_cost_idr),
      targetMarginPercent: Number(calculation.target_margin_percent),
      salePriceIdr: calculation.sale_price_idr == null ? null : Number(calculation.sale_price_idr),
      items: rows.map((row) => ({
        name: row.name,
        unit: row.unit,
        quantity: Number(row.quantity),
        unitPriceIdr: Number(row.unit_price_idr),
      })),
    });
    const product = products.find((row) => row.id === calculation.product_id);
    return {
      id: calculation.id,
      name: calculation.name,
      productName: product?.name ?? null,
      yieldQuantity: Number(calculation.yield_quantity),
      hppPerUnitIdr: result.hppPerUnitIdr,
      recommendedPriceIdr: result.recommendedPriceIdr,
      updatedAt: calculation.updated_at,
    };
  });

  return { initial, materials, products, calculations };
}
