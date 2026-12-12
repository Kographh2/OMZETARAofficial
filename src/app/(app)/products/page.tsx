import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/layout";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAssetUrl } from "@/lib/storage";
import { requireTenantContext } from "@/lib/tenant";
import { formatIDR, formatNumber } from "@/lib/utils";
import { toggleProductAvailabilityAction } from "@/app/(app)/catalog-actions";
import type { Category, Product } from "@/lib/types";

export const metadata: Metadata = { title: "Produk" };

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const context = await requireTenantContext();
  if (!context.isAdmin) return <p className="text-sm text-muted">Halaman ini hanya untuk admin toko.</p>;

  const params = await searchParams;
  const supabase = await createServerSupabase();
  let query = supabase
    .from("products")
    .select("*, category:categories(id, name)")
    .eq("tenant_id", context.tenant.id)
    .order("sort_order")
    .order("name");
  if (params.q) query = query.ilike("name", `%${params.q.trim()}%`);
  if (params.category) query = query.eq("category_id", params.category);

  const [productsResult, categoriesResult] = await Promise.all([
    query,
    supabase
      .from("categories")
      .select("id, name, sort_order, is_active")
      .eq("tenant_id", context.tenant.id)
      .order("sort_order")
      .order("name"),
  ]);

  const products = (productsResult.data ?? []) as (Product & { category?: Category | null })[];
  const categories = (categoriesResult.data ?? []) as Pick<Category, "id" | "name" | "is_active">[];
  const hasFilter = Boolean(params.q || params.category);

  return (
    <>
      <PageHeader
        title="Produk"
        description="Kelola menu, harga, ketersediaan, dan gambar produk."
        actions={
          context.access.canWrite ? (
            <ButtonLink href="/products/new" variant="primary">
              <Plus className="h-4 w-4" /> Produk baru
            </ButtonLink>
          ) : null
        }
      />

      <Card>
        <div className="border-b border-line p-3">
          <form method="GET" className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Cari nama produk"
                className="input-base pl-8"
                aria-label="Cari produk"
              />
            </div>
            <select name="category" defaultValue={params.category ?? ""} className="input-base w-auto min-w-[150px]" aria-label="Filter kategori">
              <option value="">Semua kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <button type="submit" className="inline-flex h-9 items-center rounded border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-paper-sunken">
              Terapkan
            </button>
            {hasFilter ? (
              <Link href="/products" className="text-xs text-muted underline">Reset</Link>
            ) : null}
          </form>
        </div>

        {products.length === 0 ? (
          <EmptyState
            icon={<Boxes className="h-5 w-5" />}
            title={hasFilter ? "Tidak ada produk yang cocok" : "Belum ada produk"}
            description={hasFilter ? "Coba kata kunci atau kategori lain." : "Tambahkan produk pertama agar bisa dijual di kasir dan halaman pesanan."}
            action={!hasFilter && context.access.canWrite ? <ButtonLink href="/products/new" size="sm">Tambah produk</ButtonLink> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[760px]">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Kategori</th>
                  <th className="text-right">Harga</th>
                  <th>Stok</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const imageUrl = getAssetUrl(product.image_path);
                  const low =
                    product.track_stock &&
                    product.stock_quantity !== null &&
                    Number(product.stock_quantity) <= Number(product.low_stock_threshold ?? 5);
                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          {imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={imageUrl} alt="" className="h-9 w-9 rounded border border-line object-cover" />
                          ) : (
                            <span className="flex h-9 w-9 items-center justify-center rounded border border-line bg-paper text-muted">
                              <Boxes className="h-4 w-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <Link href={`/products/${product.id}`} className="font-medium text-ink hover:underline">
                              {product.name}
                            </Link>
                            {product.sku ? <p className="text-2xs text-muted">{product.sku}</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className="text-muted">{product.category?.name ?? "Tanpa kategori"}</td>
                      <td className="text-right font-medium tabular-nums">{formatIDR(product.price_idr)}</td>
                      <td>
                        {product.track_stock ? (
                          <span className={low ? "text-xs font-medium text-danger" : "text-xs text-muted"}>
                            {formatNumber(product.stock_quantity ?? 0)}
                            {low ? " · menipis" : ""}
                          </span>
                        ) : (
                          <span className="text-2xs text-muted">Tidak dilacak</span>
                        )}
                      </td>
                      <td>
                        <Badge tone={product.is_available ? "positive" : "neutral"}>
                          {product.is_available ? "Tersedia" : "Disembunyikan"}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <ButtonLink href={`/products/${product.id}`} variant="ghost" size="sm">
                            Ubah
                          </ButtonLink>
                          {context.access.canWrite ? (
                            <form action={toggleProductAvailabilityAction}>
                              <input type="hidden" name="id" value={product.id} />
                              <input type="hidden" name="next" value={String(!product.is_available)} />
                              <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                                {product.is_available ? "Sembunyikan" : "Tampilkan"}
                              </SubmitButton>
                            </form>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-xs text-muted">
        Menyembunyikan produk tidak menghapus riwayat pesanan. Produk yang disembunyikan tidak
        dapat dipilih di kasir maupun halaman pesanan.
      </p>
    </>
  );
}
