import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import type { PaymentStatus } from "@/lib/types";

export interface ReportOrder {
  id: string;
  order_number: string;
  source: "pos" | "self_order";
  order_type: "dine_in" | "takeaway" | "pickup";
  status: string;
  customer_name: string | null;
  branch_id: string | null;
  subtotal_idr: number;
  discount_idr: number;
  tax_idr: number;
  service_charge_idr: number;
  platform_fee_idr: number;
  total_idr: number;
  paid_at: string | null;
  created_at: string;
  created_by: string | null;
}

export interface ReportItem {
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  quantity: number;
  line_total_idr: number;
}

export interface ReportPayment {
  order_id: string;
  payment_method: string | null;
  provider: string;
  status: PaymentStatus;
  amount_idr: number;
  paid_at: string | null;
}

export interface ReportTotals {
  paidCount: number;
  unpaidCount: number;
  cancelledCount: number;
  grossSalesIdr: number;
  platformFeeIdr: number;
  netRevenueIdr: number;
  /** Legacy alias for netRevenueIdr; use the explicit fields in new UI. */
  salesIdr: number;
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  serviceChargeIdr: number;
  averageOrderIdr: number;
  averageNetOrderIdr: number;
}

export interface ReportBreakdown {
  key: string;
  label: string;
  orderCount: number;
  totalIdr: number;
}

export interface ReportProduct {
  name: string;
  quantity: number;
  totalIdr: number;
}

export interface ReportDaily {
  date: string;
  orderCount: number;
  totalIdr: number;
}

export interface ReportData {
  from: string;
  to: string;
  orders: ReportOrder[];
  totals: ReportTotals;
  bySource: ReportBreakdown[];
  byType: ReportBreakdown[];
  byPayment: ReportBreakdown[];
  byCashier: ReportBreakdown[];
  byBranch: ReportBreakdown[];
  byProduct: ReportProduct[];
  daily: ReportDaily[];
  lowStock: { name: string; stock_quantity: number; low_stock_threshold: number }[];
}

function jakartaDate(value: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof value === "string" ? new Date(value) : value);
}

function addDays(date: string, days: number): string {
  const base = new Date(`${date}T12:00:00+07:00`);
  base.setUTCDate(base.getUTCDate() + days);
  return jakartaDate(base);
}

export function defaultReportRange(): { from: string; to: string } {
  const to = jakartaDate(new Date());
  return { from: addDays(to, -29), to };
}

export function normalizeReportRange(from?: string | null, to?: string | null): {
  from: string;
  to: string;
  error?: string;
} {
  const fallback = defaultReportRange();
  const start = from || fallback.from;
  const end = to || fallback.to;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return { ...fallback, error: "Format tanggal tidak valid." };
  }
  const startIso = new Date(`${start}T00:00:00+07:00`).getTime();
  const endIso = new Date(`${end}T00:00:00+07:00`).getTime();
  if (!Number.isFinite(startIso) || !Number.isFinite(endIso) || startIso > endIso) {
    return { ...fallback, error: "Tanggal awal harus sebelum tanggal akhir." };
  }
  if (endIso - startIso > 366 * 86_400_000) {
    return { ...fallback, error: "Rentang maksimal 366 hari." };
  }
  return { from: start, to: end };
}

export function rangeBounds(from: string, to: string): { fromIso: string; toIso: string } {
  return {
    fromIso: new Date(`${from}T00:00:00+07:00`).toISOString(),
    toIso: new Date(`${to}T23:59:59.999+07:00`).toISOString(),
  };
}

function netOrderTotal(order: ReportOrder): number {
  return Math.max(0, order.total_idr - order.platform_fee_idr);
}

function group(
  rows: ReportOrder[],
  key: (order: ReportOrder) => string,
  label: (key: string) => string,
): ReportBreakdown[] {
  const map = new Map<string, ReportBreakdown>();
  for (const order of rows) {
    if (!order.paid_at || order.status === "cancelled") continue;
    const value = key(order);
    const amount = netOrderTotal(order);
    const existing = map.get(value);
    if (existing) {
      existing.orderCount += 1;
      existing.totalIdr += amount;
    } else {
      map.set(value, { key: value, label: label(value), orderCount: 1, totalIdr: amount });
    }
  }
  return [...map.values()].sort((a, b) => b.totalIdr - a.totalIdr);
}

function labels(values: Record<string, string>) {
  return (key: string) => values[key] ?? key;
}

export async function loadReport(tenantId: string, from: string, to: string): Promise<ReportData> {
  const supabase = await createServerSupabase();
  const { fromIso, toIso } = rangeBounds(from, to);
  const { data: orderData, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, source, order_type, status, customer_name, branch_id, subtotal_idr, discount_idr, tax_idr, service_charge_idr, platform_fee_idr, total_idr, paid_at, created_at, created_by",
    )
    .eq("tenant_id", tenantId)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw new Error("Laporan pesanan gagal dimuat.");
  const orders = (orderData ?? []) as ReportOrder[];

  const orderIds = orders.map((order) => order.id);
  let items: ReportItem[] = [];
  let payments: ReportPayment[] = [];
  if (orderIds.length) {
    const [itemResult, paymentResult] = await Promise.all([
      supabase
        .from("order_items")
        .select("order_id, product_id, product_name_snapshot, quantity, line_total_idr")
        .eq("tenant_id", tenantId)
        .in("order_id", orderIds),
      supabase
        .from("payments")
        .select("order_id, payment_method, provider, status, amount_idr, paid_at")
        .eq("tenant_id", tenantId)
        .in("order_id", orderIds),
    ]);
    items = (itemResult.data ?? []) as ReportItem[];
    payments = (paymentResult.data ?? []) as ReportPayment[];
  }
  const { data: branchData } = await supabase
    .from("branches")
    .select("id, name")
    .eq("tenant_id", tenantId);
  const branches = new Map(
    ((branchData ?? []) as { id: string; name: string }[]).map((branch) => [branch.id, branch.name]),
  );

  const creatorIds = [...new Set(orders.map((order) => order.created_by).filter(Boolean))] as string[];
  let profiles = new Map<string, string>();
  if (creatorIds.length) {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, display_name")
      .in("id", creatorIds);
    profiles = new Map(
      ((profileData ?? []) as { id: string; display_name: string | null }[]).map((profile) => [
        profile.id,
        profile.display_name || "Staf",
      ]),
    );
  }

  const { data: stockData } = await supabase
    .from("products")
    .select("name, stock_quantity, low_stock_threshold, track_stock")
    .eq("tenant_id", tenantId)
    .eq("track_stock", true)
    .eq("is_available", true);
  const lowStock = ((stockData ?? []) as {
    name: string;
    stock_quantity: number | null;
    low_stock_threshold: number | null;
    track_stock: boolean;
  }[])
    .filter(
      (product) =>
        product.stock_quantity !== null &&
        product.low_stock_threshold !== null &&
        Number(product.stock_quantity) <= Number(product.low_stock_threshold),
    )
    .map((product) => ({
      name: product.name,
      stock_quantity: Number(product.stock_quantity),
      low_stock_threshold: Number(product.low_stock_threshold),
    }));

  const paidOrders = orders.filter((order) => order.paid_at && order.status !== "cancelled");
  const paidIds = new Set(paidOrders.map((order) => order.id));
  const paidItems = items.filter((item) => paidIds.has(item.order_id));
  const paidPayments = payments.filter((payment) => paidIds.has(payment.order_id) && payment.status === "paid");

  const grossSalesIdr = paidOrders.reduce((sum, order) => sum + order.total_idr, 0);
  const platformFeeIdr = paidOrders.reduce((sum, order) => sum + order.platform_fee_idr, 0);
  const netRevenueIdr = Math.max(0, grossSalesIdr - platformFeeIdr);
  const totals: ReportTotals = {
    paidCount: paidOrders.length,
    unpaidCount: orders.filter((order) => !order.paid_at && order.status !== "cancelled").length,
    cancelledCount: orders.filter((order) => order.status === "cancelled").length,
    grossSalesIdr,
    platformFeeIdr,
    netRevenueIdr,
    salesIdr: netRevenueIdr,
    subtotalIdr: paidOrders.reduce((sum, order) => sum + order.subtotal_idr, 0),
    discountIdr: paidOrders.reduce((sum, order) => sum + order.discount_idr, 0),
    taxIdr: paidOrders.reduce((sum, order) => sum + order.tax_idr, 0),
    serviceChargeIdr: paidOrders.reduce((sum, order) => sum + order.service_charge_idr, 0),
    averageOrderIdr: paidOrders.length ? Math.round(grossSalesIdr / paidOrders.length) : 0,
    averageNetOrderIdr: paidOrders.length ? Math.round(netRevenueIdr / paidOrders.length) : 0,
  };

  const sourceLabels = labels({ pos: "Kasir", self_order: "Pesanan pelanggan" });
  const typeLabels = labels({ dine_in: "Dine-in", takeaway: "Bawa pulang", pickup: "Ambil" });
  const paymentLabels = labels({ cash: "Tunai", qris: "QRIS", transfer: "Transfer", qris_sandbox: "QRIS lama", unpaid: "Belum dibayar" });

  const paidOrderById = new Map(paidOrders.map((order) => [order.id, order]));
  const byPaymentMap = new Map<string, ReportBreakdown>();
  for (const payment of paidPayments) {
    const key = payment.payment_method ?? payment.provider;
    const order = paidOrderById.get(payment.order_id);
    const amount = order ? netOrderTotal(order) : payment.amount_idr;
    const existing = byPaymentMap.get(key);
    if (existing) {
      existing.orderCount += 1;
      existing.totalIdr += amount;
    } else {
      byPaymentMap.set(key, { key, label: paymentLabels(key), orderCount: 1, totalIdr: amount });
    }
  }

  const productMap = new Map<string, ReportProduct>();
  for (const item of paidItems) {
    const key = item.product_id ?? item.product_name_snapshot;
    const existing = productMap.get(key);
    if (existing) {
      existing.quantity += Number(item.quantity);
      existing.totalIdr += item.line_total_idr;
    } else {
      productMap.set(key, {
        name: item.product_name_snapshot,
        quantity: Number(item.quantity),
        totalIdr: item.line_total_idr,
      });
    }
  }

  const dailyMap = new Map<string, ReportDaily>();
  for (const order of paidOrders) {
    const date = jakartaDate(order.paid_at ?? order.created_at);
    const amount = netOrderTotal(order);
    const existing = dailyMap.get(date);
    if (existing) {
      existing.orderCount += 1;
      existing.totalIdr += amount;
    } else {
      dailyMap.set(date, { date, orderCount: 1, totalIdr: amount });
    }
  }

  return {
    from,
    to,
    orders,
    totals,
    bySource: group(paidOrders, (order) => order.source, sourceLabels),
    byType: group(paidOrders, (order) => order.order_type, typeLabels),
    byPayment: [...byPaymentMap.values()].sort((a, b) => b.totalIdr - a.totalIdr),
    byCashier: group(
      paidOrders,
      (order) => (order.created_by ? profiles.get(order.created_by) ?? "Staf" : "Pesanan pelanggan"),
      (key) => key,
    ),
    byBranch: group(
      paidOrders,
      (order) => (order.branch_id ? branches.get(order.branch_id) ?? "Cabang" : "Tanpa cabang"),
      (key) => key,
    ),
    byProduct: [...productMap.values()].sort((a, b) => b.totalIdr - a.totalIdr),
    daily: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    lowStock,
  };
}
