import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/layout";
import { requireTenantContext } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { ProductForm } from "../product-form";
import type { Category } from "@/lib/types";

export const metadata: Metadata = { title: "Produk baru" };

export default async function NewProductPage() {
  const context = await requireTenantContext();
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("categories")
    .select("id, name, is_active")
    .eq("tenant_id", context.tenant.id)
    .order("sort_order")
    .order("name");

  return (
    <>
      <PageHeader title="Produk baru" description="Isi informasi dasar. Opsi seperti ukuran atau tingkat gula dapat ditambahkan setelah produk dibuat." />
      <ProductForm categories={(data ?? []) as Pick<Category, "id" | "name" | "is_active">[]} canWrite={context.access.canWrite} />
    </>
  );
}
