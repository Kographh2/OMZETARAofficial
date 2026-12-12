import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/layout";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { formatIDR, formatNumber } from "@/lib/utils";
import { updateStockAction } from "@/app/(app)/catalog-actions";
import type { Product } from "@/lib/types";

export const metadata: Metadata = { title: "Inventaris" };

export default async function InventoryPage() {
  const context = await requireTenantContext();
  if (!context.isAdmin) return <p className="text-sm text-muted">Halaman ini hanya untuk admin toko.</p>;

  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("products")
    .select("id, name, sku, price_idr, track_stock, stock_quantity, low_stock_threshold, is_available")
    .eq("tenant_id", context.tenant.id)
    .order("name");

  const products = (data ?? []) as Pick<
    Product,
    "id" | "name" | "sku" | "price_idr" | "track_stock" | "stock_quantity" | "low_stock_threshold" | "is_available"
  >[];
  const tracked = products.filter((product) => product.track_stock);
  const low = tracked.filter(
    (product) => Number(product.stock_quantity ?? 0) <= Number(product.low_stock_threshold ?? 5),
  );
  const inventoryValue = tracked.reduce(
    (sum, product) => sum + Number(product.stock_quantity ?? 0) * Number(product.price_idr),
    0,
  );

  return (
    <>
      <PageHeader
        title="Inventaris"
        description="Pantau stok produk. Penyesuaian dicatat di audit log; riwayat transaksi tidak berubah."
        actions={<Link href="/products" className="text-sm text-accent hover:underline">Kelola produk</Link>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card-base px-4 py-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Produk dilacak</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{tracked.length}</p>
        </div>
        <div className="card-base px-4 py-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Stok menipis</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${low.length ? "text-danger" : "text-ink"}`}>{low.length}</p>
        </div>
        <div className="card-base px-4 py-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Nilai stok (harga jual)</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatIDR(inventoryValue)}</p>
        </div>
      </div>

      {low.length > 0 ? (
        <div className="mb-4 rounded border border-warning/30 bg-warningSoft px-3.5 py-2.5 text-xs leading-5 text-warning">
          <span className="inline-flex items-center gap-1.5 font-semibold"><TriangleAlert className="h-3.5 w-3.5" /> {low.length} produk menipis.</span>{" "}
          Periksa kuantitas sebelum jam sibuk.
        </div>
      ) : null}

      <Card>
        <CardHeader title="Daftar stok" description="Hanya produk dengan pelacakan stok aktif yang dapat diubah di sini." />
        {tracked.length === 0 ? (
          <EmptyState
            icon={<PackageSearch className="h-5 w-5" />}
            title="Belum ada produk dilacak"
            description="Aktifkan 'Lacak stok' pada produk untuk mulai memantau kuantitas."
            action={<Link href="/products" className="text-sm font-medium text-accent hover:underline">Buka produk</Link>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[720px]">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th className="text-right">Stok</th>
                  <th>Ambang</th>
                  <th>Status</th>
                  <th className="text-right">Sesuaikan</th>
                </tr>
              </thead>
              <tbody>
                {tracked.map((product) => {
                  const quantity = Number(product.stock_quantity ?? 0);
                  const isLow = quantity <= Number(product.low_stock_threshold ?? 5);
                  return (
                    <tr key={product.id}>
                      <td>
                        <Link href={`/products/${product.id}`} className="font-medium text-ink hover:underline">{product.name}</Link>
                        {product.sku ? <p className="text-2xs text-muted">{product.sku}</p> : null}
                      </td>
                      <td className={`text-right tabular-nums font-medium ${isLow ? "text-danger" : "text-ink"}`}>{formatNumber(quantity)}</td>
                      <td className="tabular-nums text-muted">{product.low_stock_threshold ?? 5}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {isLow ? <Badge tone="danger">Menipis</Badge> : <Badge tone="positive">Aman</Badge>}
                          {!product.is_available ? <Badge>Disembunyikan</Badge> : null}
                        </div>
                      </td>
                      <td>
                        <form action={updateStockAction} className="flex items-center justify-end gap-1.5">
                          <input type="hidden" name="id" value={product.id} />
                          <input
                            name="stockQuantity"
                            type="number"
                            min={0}
                            step="0.001"
                            defaultValue={quantity}
                            className="h-8 w-24 rounded border border-line bg-white px-2 text-right text-sm tabular-nums focus:border-ink focus:outline-none"
                            aria-label={`Stok ${product.name}`}
                          />
                          <SubmitButton variant="secondary" size="sm" pendingLabel="…" disabled={!context.access.canWrite}>
                            Simpan
                          </SubmitButton>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs leading-5 text-muted">
        Versi ini tidak mengurangi stok otomatis saat pembayaran. Penjualan dan stok fisik harus
        direkonsiliasi melalui halaman ini. Jangan mengandalkan stok sebagai pengganti stock opname.
      </p>
    </>
  );
}
