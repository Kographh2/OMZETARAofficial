import Link from "next/link";
import { ArrowLeft, ImagePlus, Save } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Field } from "@/components/ui/layout";
import { getAssetUrl } from "@/lib/storage";
import { saveProductAction } from "@/app/(app)/catalog-actions";
import type { Category, Product } from "@/lib/types";

export function ProductForm({
  product,
  categories,
  canWrite,
}: {
  product?: (Product & { category?: Category | null }) | null;
  categories: Pick<Category, "id" | "name" | "is_active">[];
  canWrite: boolean;
}) {
  const imageUrl = getAssetUrl(product?.image_path);
  return (
    <form action={saveProductAction} className="space-y-4">
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      {product?.image_path ? <input type="hidden" name="currentImagePath" value={product.image_path} /> : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Informasi produk" description="Nama dan deskripsi yang dilihat pelanggan." />
          <div className="space-y-4 p-4">
            <Field label="Nama produk" htmlFor="name">
              <input id="name" name="name" required maxLength={120} className="input-base" defaultValue={product?.name ?? ""} placeholder="Contoh: Kopi Susu Gula Aren" />
            </Field>
            <Field label="Kategori" htmlFor="categoryId">
              <select id="categoryId" name="categoryId" className="input-base" defaultValue={product?.category_id ?? ""}>
                <option value="">Tanpa kategori</option>
                {categories.filter((category) => category.is_active || category.id === product?.category_id).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Deskripsi" htmlFor="description" help="Opsional. Tampil di halaman pesanan.">
              <textarea id="description" name="description" rows={4} maxLength={600} className="input-base resize-y" defaultValue={product?.description ?? ""} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Harga jual (Rp)" htmlFor="priceIdr">
                <input id="priceIdr" name="priceIdr" type="number" min={0} step={1} required className="input-base" defaultValue={product?.price_idr ?? ""} placeholder="25000" />
              </Field>
              <Field label="Harga modal (Rp)" htmlFor="costIdr" help="Opsional, untuk perkiraan margin.">
                <input id="costIdr" name="costIdr" type="number" min={0} step={1} className="input-base" defaultValue={product?.cost_idr ?? 0} />
              </Field>
            </div>
            <Field label="SKU" htmlFor="sku" help="Opsional. Gunakan kode unik untuk pemindaian barcode.">
              <input id="sku" name="sku" maxLength={60} className="input-base" defaultValue={product?.sku ?? ""} placeholder="KOPI-001" />
            </Field>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Gambar produk" description="PNG, JPEG, atau WebP hingga 8 MB." />
            <div className="space-y-3 p-4">
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageUrl} alt="Gambar produk saat ini" className="aspect-[4/3] w-full rounded border border-line object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded border border-dashed border-line bg-paper text-muted">
                  <ImagePlus className="h-6 w-6" />
                </div>
              )}
              <Field label="Unggah gambar" htmlFor="image">
                <input id="image" name="image" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-xs text-muted file:mr-2 file:rounded file:border file:border-line file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-ink" />
              </Field>
              {product?.image_path ? (
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" name="removeImage" className="h-3.5 w-3.5 rounded border-line text-accent" />
                  Hapus gambar saat menyimpan
                </label>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader title="Penjualan & stok" />
            <div className="space-y-3 p-4">
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" name="isAvailable" defaultChecked={product ? product.is_available : true} className="mt-0.5 h-4 w-4 rounded border-line text-accent" />
                <span>Tersedia untuk dijual</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" name="isFeatured" defaultChecked={product?.is_featured ?? false} className="mt-0.5 h-4 w-4 rounded border-line text-accent" />
                <span>Tandai sebagai unggulan</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" name="trackStock" defaultChecked={product?.track_stock ?? false} className="mt-0.5 h-4 w-4 rounded border-line text-accent" />
                <span>Lacak stok produk ini</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Stok saat ini" htmlFor="stockQuantity">
                  <input id="stockQuantity" name="stockQuantity" type="number" min={0} step="0.001" className="input-base" defaultValue={product?.stock_quantity ?? 0} />
                </Field>
                <Field label="Ambang menipis" htmlFor="lowStockThreshold">
                  <input id="lowStockThreshold" name="lowStockThreshold" type="number" min={0} step={1} className="input-base" defaultValue={product?.low_stock_threshold ?? 5} />
                </Field>
              </div>
              <p className="text-2xs leading-5 text-muted">Stok tidak otomatis berkurang pada versi ini; perbarui melalui inventaris setelah penjualan.</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Urutan tampil" />
            <div className="p-4">
              <Field label="Urutan" htmlFor="sortOrder" help="Angka lebih kecil tampil lebih awal.">
                <input id="sortOrder" name="sortOrder" type="number" min={0} max={9999} className="input-base" defaultValue={product?.sort_order ?? 0} />
              </Field>
            </div>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/products" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke produk
        </Link>
        <SubmitButton disabled={!canWrite} pendingLabel="Menyimpan…">
          <Save className="h-4 w-4" /> {product ? "Simpan perubahan" : "Buat produk"}
        </SubmitButton>
      </div>
    </form>
  );
}
