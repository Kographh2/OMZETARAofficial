import { requireTenantAdmin } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { calculateProductPerformance, type ProductPerformanceInput } from "@/lib/calculators/finance";
import { CalculatorsWorkspace } from "./calculators-workspace";

export const metadata = { title: "Kalkulator Keuangan" };

function last30DaysJakarta(): string {
  const base = new Date();
  base.setUTCDate(base.getUTCDate() - 30);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

export default async function CalculatorsPage() {
  const supabase = await createServerSupabase();
  const context = await requireTenantAdmin();
  const from = last30DaysJakarta();

  const { data: orderRows } = await supabase
    .from("orders")
    .select("id")
    .eq("tenant_id", context.tenant.id)
    .not("status", "eq", "cancelled")
    .not("paid_at", "is", null)
    .gte("paid_at", `${from}T00:00:00+07:00`)
    .order("paid_at", { ascending: false })
    .limit(5000);

  const orderIds = (orderRows ?? []).map((order) => order.id);
  const items = orderIds.length
    ? ((
        await supabase
          .from("order_items")
          .select("product_id, product_name_snapshot, quantity, line_total_idr")
          .eq("tenant_id", context.tenant.id)
          .in("order_id", orderIds)
      ).data ?? []
    ) : [];

  const productIds = [...new Set(items.map((item) => item.product_id).filter(Boolean))] as string[];
  const { data: productRows } = productIds.length
    ? await supabase.from("products").select("id, name, cost_idr").in("id", productIds)
    : { data: [] as { id: string; name: string; cost_idr: number }[] };

  const costById = new Map((productRows ?? []).map((product) => [product.id, Number(product.cost_idr)]));
  const nameById = new Map((productRows ?? []).map((product) => [product.id, product.name]));

  const aggregated = new Map<string, ProductPerformanceInput>();
  for (const item of items) {
    const key = item.product_id ?? item.product_name_snapshot;
    const current = aggregated.get(key) ?? {
      name: nameById.get(item.product_id ?? "") ?? item.product_name_snapshot,
      revenueIdr: 0,
      cogsIdr: 0,
      quantity: 0,
    };
    const quantity = Number(item.quantity) || 0;
    current.revenueIdr += Number(item.line_total_idr) || 0;
    current.quantity += quantity;
    current.cogsIdr += (costById.get(item.product_id ?? "") ?? 0) * quantity;
    aggregated.set(key, current);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Kalkulator keuangan</h1>
        <p className="mt-1 text-sm text-muted">
          Simulasi laba, margin, BEP, diskon, dan target omzet, plus performa produk nyata 30 hari terakhir.
        </p>
      </div>
      <CalculatorsWorkspace products={calculateProductPerformance([...aggregated.values()])} />
    </div>
  );
}
