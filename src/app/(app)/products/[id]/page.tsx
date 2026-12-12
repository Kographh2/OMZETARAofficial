import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { requireTenantContext } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { ProductForm } from "../product-form";
import type { Category, Product } from "@/lib/types";

export const metadata: Metadata = { title: "Ubah produk" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await requireTenantContext();
  const { id } = await params;
  const supabase = await createServerSupabase();
  const [productResult, categoriesResult] = await Promise.all([
    supabase
      .from("products")
      .select("*, category:categories(id, name)")
      .eq("id", id)
      .eq("tenant_id", context.tenant.id)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("id, name, is_active")
      .eq("tenant_id", context.tenant.id)
      .order("sort_order")
      .order("name"),
  ]);

  if (!productResult.data) notFound();
  const product = productResult.data as Product & { category?: Category | null };

  return (
    <>
      <PageHeader title={product.name} description="Perubahan harga dan ketersediaan berlaku untuk transaksi berikutnya." breadcrumb="Produk / Ubah" />
      <ProductForm
        product={product}
        categories={(categoriesResult.data ?? []) as Pick<Category, "id" | "name" | "is_active">[]}
        canWrite={context.access.canWrite}
      />
    </>
  );
}
