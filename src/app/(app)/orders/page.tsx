import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/layout";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { formatDateTime, formatIDR } from "@/lib/utils";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, PAYMENT_STATUS_LABELS, paymentStatusTone } from "@/lib/orders/status";
import type { OrderStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Pesanan" };

const STATUSES: OrderStatus[] = ["pending", "accepted", "preparing", "ready", "completed", "cancelled"];

interface OrderRow {
  id: string;
  order_number: string;
  source: "pos" | "self_order";
  order_type: string;
  customer_name: string | null;
  status: OrderStatus;
  total_idr: number;
  paid_at: string | null;
  created_at: string;
  branch: { name: string }[] | null;
  payments: { status: string; payment_method: string | null }[];
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const context = await requireTenantContext();
  const params = await searchParams;
  const activeStatus = STATUSES.includes(params.status as OrderStatus)
    ? (params.status as OrderStatus)
    : null;
  const supabase = await createServerSupabase();

  let query = supabase
    .from("orders")
    .select(
      "id, order_number, source, order_type, customer_name, status, total_idr, paid_at, created_at, branch:branches(name), payments(status, payment_method)",
    )
    .eq("tenant_id", context.tenant.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (activeStatus) query = query.eq("status", activeStatus);
  if (params.q) query = query.ilike("order_number", `%${params.q.trim()}%`);

  const [ordersResult, countsResult] = await Promise.all([
    query,
    Promise.all(
      STATUSES.map((status) =>
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", context.tenant.id)
          .eq("status", status),
      ),
    ),
  ]);
  const orders = (ordersResult.data ?? []) as OrderRow[];
  const counts = new Map(STATUSES.map((status, index) => [status, countsResult[index].count ?? 0]));
  const totalCount = [...counts.values()].reduce((sum, value) => sum + value, 0);

  return (
    <>
      <PageHeader
        title="Pesanan"
        description="Pesanan dari kasir dan halaman mandiri. Status tidak mengubah status pembayaran."
        actions={
          context.access.canWrite ? (
            <ButtonLink href="/pos" variant="primary">
              <Plus className="h-4 w-4" /> Transaksi baru
            </ButtonLink>
          ) : null
        }
      />

      <Card>
        <div className="border-b border-line p-3">
          <div className="flex flex-wrap gap-1.5">
            <Link
              href="/orders"
              className={`rounded border px-2.5 py-1 text-xs font-medium ${!activeStatus ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-paper"}`}
            >
              Semua <span className="ml-1 opacity-70">{totalCount}</span>
            </Link>
            {STATUSES.map((status) => (
              <Link
                key={status}
                href={`/orders?status=${status}`}
                className={`rounded border px-2.5 py-1 text-xs font-medium ${activeStatus === status ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-paper"}`}
              >
                {ORDER_STATUS_LABELS[status]} <span className="ml-1 opacity-70">{counts.get(status) ?? 0}</span>
              </Link>
            ))}
          </div>
          <form method="GET" className="mt-2.5 flex max-w-sm gap-2">
            {activeStatus ? <input type="hidden" name="status" value={activeStatus} /> : null}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input name="q" defaultValue={params.q ?? ""} placeholder="Cari nomor pesanan" className="input-base pl-8" aria-label="Cari pesanan" />
            </div>
            <button type="submit" className="inline-flex h-9 items-center rounded border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-paper-sunken">Cari</button>
          </form>
        </div>

        {orders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title={params.q || activeStatus ? "Tidak ada pesanan yang cocok" : "Belum ada pesanan"}
            description={params.q || activeStatus ? "Coba filter status atau kata kunci lain." : "Transaksi kasir dan pesanan pelanggan akan tampil di sini."}
            action={!params.q && !activeStatus && context.access.canWrite ? <ButtonLink href="/pos" size="sm">Buka kasir</ButtonLink> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[820px]">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Pelanggan</th>
                  <th>Jenis</th>
                  <th>Pembayaran</th>
                  <th className="text-right">Total</th>
                  <th>Status</th>
                  <th>Waktu</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const latestPayment = order.payments?.[0];
                  return (
                    <tr key={order.id} className="cursor-pointer">
                      <td>
                        <Link href={`/orders/${order.id}`} className="font-medium text-ink hover:underline">{order.order_number}</Link>
                        <div className="mt-0.5 flex gap-1">
                          {order.source === "self_order" ? <Badge tone="info">Mandiri</Badge> : <Badge>Kasir</Badge>}
                          {order.branch?.[0]?.name ? <span className="text-2xs text-muted">{order.branch[0].name}</span> : null}
                        </div>
                      </td>
                      <td className="text-muted">{order.customer_name || "—"}</td>
                      <td className="text-xs capitalize text-muted">{order.order_type.replace("_", " ")}</td>
                      <td>
                        {order.paid_at ? (
                          <Badge tone="positive">Lunas</Badge>
                        ) : latestPayment ? (
                          <Badge tone={paymentStatusTone(latestPayment.status)}>{PAYMENT_STATUS_LABELS[latestPayment.status] ?? latestPayment.status}</Badge>
                        ) : (
                          <Badge tone="warning">Belum dibayar</Badge>
                        )}
                      </td>
                      <td className="text-right font-medium tabular-nums">{formatIDR(order.total_idr)}</td>
                      <td><Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge></td>
                      <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(order.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">Menampilkan maksimal 100 pesanan terbaru. Gunakan pencarian atau filter status untuk mempersempit hasil.</p>
    </>
  );
}
