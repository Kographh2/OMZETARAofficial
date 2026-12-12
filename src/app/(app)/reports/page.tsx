import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Download, FileSpreadsheet, FileText, PackageSearch } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, PageHeader } from "@/components/ui/layout";
import { EmptyState } from "@/components/ui/layout";
import { requireTenantAdmin } from "@/lib/tenant";
import { loadReport, normalizeReportRange, type ReportBreakdown } from "@/lib/reports";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Laporan" };

function BreakdownCard({ title, rows }: { title: string; rows: ReportBreakdown[] }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="divide-y divide-line">
        {rows.length === 0 ? <p className="px-4 py-4 text-xs text-muted">Belum ada data.</p> : rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
            <span className="min-w-0 truncate text-ink">{row.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{row.orderCount} · <span className="font-medium text-ink">{formatIDR(row.totalIdr)}</span></span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const context = await requireTenantAdmin();
  const params = await searchParams;
  const range = normalizeReportRange(params.from, params.to);
  let report;
  let error: string | null = range.error ?? null;
  try {
    report = await loadReport(context.tenant.id, range.from, range.to);
  } catch (loadError) {
    error = loadError instanceof Error ? loadError.message : "Laporan gagal dimuat.";
    report = null;
  }
  const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  const exportBase = `/api/reports/export?${query}`;
  const maxDaily = Math.max(1, ...(report?.daily.map((day) => day.totalIdr) ?? [1]));

  return (
    <>
      <PageHeader
        title="Laporan"
        description="Penjualan toko berdasarkan pesanan yang sudah terverifikasi lunas (paid_at terisi), di luar biaya platform."
        actions={
          <>
            <a href={`${exportBase}&format=csv`} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"><Download className="h-3.5 w-3.5" /> CSV</a>
            <a href={`${exportBase}&format=xlsx`} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</a>
            <a href={`${exportBase}&format=pdf`} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-2 text-xs font-medium text-white hover:bg-ink/90"><FileText className="h-3.5 w-3.5" /> PDF</a>
          </>
        }
      />
      {error ? <Alert tone="danger" className="mb-4">{error}</Alert> : null}

      <Card className="mb-4">
        <form method="get" className="flex flex-wrap items-end gap-3 p-4">
          <label className="text-xs font-medium text-muted">
            Dari tanggal
            <input type="date" name="from" defaultValue={range.from} className="input-base mt-1 block w-40" />
          </label>
          <label className="text-xs font-medium text-muted">
            Sampai tanggal
            <input type="date" name="to" defaultValue={range.to} className="input-base mt-1 block w-40" />
          </label>
          <button type="submit" className="rounded-md border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper">Terapkan</button>
          <span className="text-2xs leading-5 text-muted">Maksimal 366 hari. Tanggal mengikuti Asia/Jakarta.</span>
        </form>
      </Card>

      {!report ? null : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-2xs uppercase tracking-wider text-muted">Penjualan toko</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{formatIDR(report.totals.salesIdr)}</p>
              <p className="mt-1 text-2xs text-muted">{report.totals.paidCount} pesanan lunas · di luar biaya platform</p>
            </div>
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-2xs uppercase tracking-wider text-muted">Rata-rata pesanan</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{formatIDR(report.totals.averageOrderIdr)}</p>
            </div>
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-2xs uppercase tracking-wider text-muted">Pajak, service & platform</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{formatIDR(report.totals.taxIdr + report.totals.serviceChargeIdr + report.totals.platformFeeIdr)}</p>
            </div>
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-2xs uppercase tracking-wider text-muted">Belum dibayar</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{report.totals.unpaidCount}</p>
              <p className="mt-1 text-2xs text-muted">{report.totals.cancelledCount} dibatalkan</p>
            </div>
          </div>

          <div className="mb-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader
                title="Penjualan harian"
                description={`${formatDate(report.from)} – ${formatDate(report.to)}`}
                action={<Badge tone="neutral"><BarChart3 className="mr-1 h-3 w-3" /> Paid only</Badge>}
              />
              {report.daily.length === 0 ? (
                <EmptyState icon={<BarChart3 className="h-6 w-6" />} title="Belum ada penjualan lunas" description="Pilih rentang lain atau selesaikan pembayaran pesanan." />
              ) : (
                <div className="overflow-x-auto p-4">
                  <div className="flex h-40 min-w-[520px] items-end gap-1.5 border-b border-line pb-1">
                    {report.daily.map((day) => (
                      <div key={day.date} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${day.date}: ${formatIDR(day.totalIdr)} (${day.orderCount} pesanan)`}>
                        <div
                          className="w-full max-w-8 rounded-t bg-accent/80 transition-colors group-hover:bg-accent"
                          style={{ height: `${Math.max(4, (day.totalIdr / maxDaily) * 140)}px` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-2xs text-muted">
                    <span>{formatDate(report.daily[0]?.date ?? report.from)}</span>
                    <span>{formatDate(report.daily[report.daily.length - 1]?.date ?? report.to)}</span>
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Ringkasan nilai" />
              <dl className="space-y-2 p-4 text-xs">
                {[
                  ["Subtotal", report.totals.subtotalIdr],
                  ["Diskon", -report.totals.discountIdr],
                  ["Pajak", report.totals.taxIdr],
                  ["Service charge", report.totals.serviceChargeIdr],
                  ["Biaya platform", report.totals.platformFeeIdr],
                  ["Penjualan toko", report.totals.salesIdr],
                  ["Total dibayar pelanggan", report.totals.salesIdr + report.totals.platformFeeIdr],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-3">
                    <dt className="text-muted">{label}</dt>
                    <dd className={`tabular-nums ${Number(value) < 0 ? "text-danger" : "text-ink"}`}>{formatIDR(Number(value))}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>

          <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <BreakdownCard title="Sumber pesanan" rows={report.bySource} />
            <BreakdownCard title="Tipe pesanan" rows={report.byType} />
            <BreakdownCard title="Metode pembayaran" rows={report.byPayment} />
            <BreakdownCard title="Kasir / pembuat" rows={report.byCashier} />
            <BreakdownCard title="Cabang" rows={report.byBranch} />
            <Card>
              <CardHeader title="Stok menipis" action={<Link href="/inventory" className="text-2xs font-medium text-accent hover:underline">Kelola</Link>} />
              <div className="divide-y divide-line">
                {report.lowStock.length === 0 ? <p className="px-4 py-4 text-xs text-muted">Tidak ada produk di bawah ambang stok.</p> : report.lowStock.slice(0, 6).map((product) => (
                  <div key={product.name} className="flex justify-between gap-2 px-4 py-2.5 text-xs">
                    <span className="truncate text-ink">{product.name}</span>
                    <span className="shrink-0 text-danger">{product.stock_quantity} / {product.low_stock_threshold}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Produk terlaris" description="Berdasarkan item pada pesanan lunas." />
            {report.byProduct.length === 0 ? (
              <EmptyState icon={<PackageSearch className="h-6 w-6" />} title="Belum ada item terjual" description="Produk muncul setelah pesanan lunas." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                      <th className="px-4 py-2 font-medium">Produk</th>
                      <th className="px-4 py-2 text-right font-medium">Terjual</th>
                      <th className="px-4 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {report.byProduct.slice(0, 20).map((product) => (
                      <tr key={product.name}>
                        <td className="px-4 py-2.5 text-xs text-ink">{product.name}</td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums text-muted">{product.quantity}</td>
                        <td className="px-4 py-2.5 text-right text-xs font-medium tabular-nums text-ink">{formatIDR(product.totalIdr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="mt-3 text-2xs leading-5 text-muted">
            Laporan memakai pesanan dengan <span className="font-medium">paid_at</span> pada rentang tanggal, bukan status pesanan saja.
            Penjualan toko tidak termasuk biaya platform; total dibayar pelanggan mencakup biaya platform.
            Pesanan tunai dan pembayaran manual yang dikonfirmasi admin termasuk; sandbox tidak dianggap uang nyata.
          </p>
        </>
      )}
    </>
  );
}
