import type { Metadata } from "next";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { Button, ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { deleteCategoryAction, saveCategoryAction } from "@/app/(app)/catalog-actions";
import type { Category } from "@/lib/types";

export const metadata: Metadata = { title: "Kategori" };

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const context = await requireTenantContext();
  if (!context.isAdmin) {
    return <p className="text-sm text-muted">Halaman ini hanya untuk admin toko.</p>;
  }
  const params = await searchParams;
  const supabase = await createServerSupabase();
  const [categoriesResult, productsResult] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .order("sort_order")
      .order("name"),
    supabase
      .from("products")
      .select("category_id")
      .eq("tenant_id", context.tenant.id),
  ]);

  const categories = (categoriesResult.data ?? []) as Category[];
  const counts = new Map<string, number>();
  for (const product of productsResult.data ?? []) {
    if (product.category_id) counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1);
  }
  const editing = params.edit ? categories.find((category) => category.id === params.edit) ?? null : null;

  return (
    <>
      <PageHeader
        title="Kategori"
        description="Kelompokkan menu agar pelanggan lebih mudah memilih. Urutan kecil tampil lebih dahulu."
        actions={<ButtonLink href="/products" variant="secondary">Lihat produk</ButtonLink>}
      />

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card className="h-fit">
          <CardHeader
            title={editing ? "Ubah kategori" : "Kategori baru"}
            description={editing ? editing.name : "Nama kategori harus unik di toko ini."}
            action={editing ? <ButtonLink href="/categories" variant="ghost" size="sm">Batal</ButtonLink> : undefined}
          />
          <form action={saveCategoryAction} className="space-y-4 p-4">
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label="Nama kategori" htmlFor="name">
              <input
                id="name"
                name="name"
                required
                maxLength={60}
                className="input-base"
                defaultValue={editing?.name ?? ""}
                placeholder="Contoh: Kopi"
              />
            </Field>
            <Field label="Urutan tampil" htmlFor="sortOrder" help="Angka lebih kecil tampil lebih awal.">
              <input
                id="sortOrder"
                name="sortOrder"
                type="number"
                min={0}
                max={9999}
                className="input-base"
                defaultValue={editing?.sort_order ?? 0}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={editing ? editing.is_active : true}
                className="h-4 w-4 rounded border-line text-accent focus:ring-accent"
              />
              Tampilkan kategori
            </label>
            <SubmitButton className="w-full" pendingLabel="Menyimpan…">
              <Plus className="h-4 w-4" /> {editing ? "Simpan perubahan" : "Tambah kategori"}
            </SubmitButton>
          </form>
        </Card>

        <Card>
          <CardHeader title={`${categories.length} kategori`} description="Kategori nonaktif tidak tampil di halaman pesanan." />
          {categories.length === 0 ? (
            <EmptyState
              icon={<Tags className="h-5 w-5" />}
              title="Belum ada kategori"
              description="Buat kategori pertama agar produk lebih teratur."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base min-w-[540px]">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Produk</th>
                    <th>Urutan</th>
                    <th>Status</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category) => (
                    <tr key={category.id}>
                      <td className="font-medium">{category.name}</td>
                      <td className="tabular-nums text-muted">{counts.get(category.id) ?? 0}</td>
                      <td className="tabular-nums text-muted">{category.sort_order}</td>
                      <td>
                        <Badge tone={category.is_active ? "positive" : "neutral"}>
                          {category.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <ButtonLink href={`/categories?edit=${category.id}`} variant="ghost" size="sm">
                            <Pencil className="h-3.5 w-3.5" /> Ubah
                          </ButtonLink>
                          <form action={deleteCategoryAction}>
                            <input type="hidden" name="id" value={category.id} />
                            <SubmitButton
                              variant="ghost"
                              size="sm"
                              className="text-danger hover:bg-dangerSoft"
                              confirmMessage={`Hapus kategori "${category.name}"? Produk di dalamnya tidak terhapus.`}
                              pendingLabel="Menghapus…"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </SubmitButton>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
