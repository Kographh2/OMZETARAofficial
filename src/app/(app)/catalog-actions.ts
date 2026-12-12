"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { assertQuota, requireWritableTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import {
  branchSchema,
  categorySchema,
  firstIssue,
  productSchema,
} from "@/lib/validation";
import { UPLOAD_RULES, validateFileSignature, validateUploadFile } from "@/lib/storage";
import { STORAGE_BUCKET } from "@/lib/config";

function notice(path: string, message: string, kind: "success" | "error" = "success"): never {
  redirect(`${path}?notif=${encodeURIComponent(message)}&kind=${kind}`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Terjadi kesalahan.";
}

export async function saveCategoryAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = categorySchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      sortOrder: formData.get("sortOrder") ?? 0,
      isActive: formData.get("isActive"),
    });
    if (!parsed.success) notice("/categories", firstIssue(parsed.error), "error");

    const supabase = await createServerSupabase();
    if (parsed.data.id) {
      const { error } = await supabase
        .from("categories")
        .update({
          name: parsed.data.name,
          sort_order: parsed.data.sortOrder,
          is_active: parsed.data.isActive,
        })
        .eq("id", parsed.data.id)
        .eq("tenant_id", context.tenant.id);
      if (error) {
        notice("/categories", error.code === "23505" ? "Nama kategori sudah ada." : "Kategori gagal disimpan.", "error");
      }
    } else {
      const { error } = await supabase.from("categories").insert({
        tenant_id: context.tenant.id,
        name: parsed.data.name,
        sort_order: parsed.data.sortOrder,
        is_active: parsed.data.isActive,
      });
      if (error) {
        notice("/categories", error.code === "23505" ? "Nama kategori sudah ada." : "Kategori gagal dibuat.", "error");
      }
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: parsed.data.id ? "category.updated" : "category.created",
      targetType: "category",
      targetId: parsed.data.id ?? null,
      metadata: { name: parsed.data.name },
    });
    revalidatePath("/categories");
    revalidatePath("/products");
    notice("/categories", parsed.data.id ? "Kategori diperbarui." : "Kategori dibuat.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/categories", errorMessage(error), "error");
  }
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const id = String(formData.get("id") ?? "");
    if (!id) notice("/categories", "Kategori tidak ditemukan.", "error");
    const supabase = await createServerSupabase();
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", id)
      .eq("tenant_id", context.tenant.id);
    if (error) notice("/categories", "Kategori gagal dihapus.", "error");

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "category.deleted",
      targetType: "category",
      targetId: id,
    });
    revalidatePath("/categories");
    revalidatePath("/products");
    notice("/categories", "Kategori dihapus. Produk terkait menjadi tanpa kategori.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/categories", errorMessage(error), "error");
  }
}

export async function saveBranchAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = branchSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      code: formData.get("code"),
      address: formData.get("address"),
      phone: formData.get("phone"),
      isActive: formData.get("isActive"),
    });
    if (!parsed.success) notice("/branches", firstIssue(parsed.error), "error");

    if (!parsed.data.id) await assertQuota(context, "branch");
    const supabase = await createServerSupabase();
    const payload = {
      name: parsed.data.name,
      code: parsed.data.code?.toUpperCase() || null,
      address: parsed.data.address ?? null,
      phone: parsed.data.phone || null,
      is_active: parsed.data.isActive,
    };

    if (parsed.data.id) {
      const { error } = await supabase
        .from("branches")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", context.tenant.id);
      if (error) notice("/branches", "Cabang gagal disimpan.", "error");
    } else {
      const { error } = await supabase.from("branches").insert({
        tenant_id: context.tenant.id,
        ...payload,
      });
      if (error) notice("/branches", "Cabang gagal dibuat.", "error");
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: parsed.data.id ? "branch.updated" : "branch.created",
      targetType: "branch",
      targetId: parsed.data.id ?? null,
      metadata: { name: parsed.data.name },
    });
    revalidatePath("/branches");
    notice("/branches", parsed.data.id ? "Cabang diperbarui." : "Cabang dibuat.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/branches", errorMessage(error), "error");
  }
}

export async function deleteBranchAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const id = String(formData.get("id") ?? "");
    const supabase = await createServerSupabase();
    const { count } = await supabase
      .from("branches")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true);
    if ((count ?? 0) <= 1) notice("/branches", "Minimal satu cabang aktif harus tersedia.", "error");

    const { error } = await supabase
      .from("branches")
      .update({ is_active: false })
      .eq("id", id)
      .eq("tenant_id", context.tenant.id);
    if (error) notice("/branches", "Cabang gagal dinonaktifkan.", "error");

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "branch.deactivated",
      targetType: "branch",
      targetId: id,
    });
    revalidatePath("/branches");
    notice("/branches", "Cabang dinonaktifkan. Data historis tetap tersimpan.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/branches", errorMessage(error), "error");
  }
}

async function uploadProductImage(
  contextTenantId: string,
  file: File,
): Promise<{ path: string } | { error: string }> {
  const validation = validateUploadFile(file, UPLOAD_RULES.product);
  if (!validation.ok) return { error: validation.error };
  const signature = await validateFileSignature(file, UPLOAD_RULES.product);
  if (!signature.ok) return { error: signature.error };

  const supabase = await createServerSupabase();
  const path = `tenants/${contextTenantId}/products/${crypto.randomUUID()}.${validation.extension}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) return { error: "Gambar gagal diunggah." };
  return { path };
}

export async function saveProductAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = productSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      categoryId: formData.get("categoryId"),
      sku: formData.get("sku"),
      description: formData.get("description"),
      priceIdr: formData.get("priceIdr"),
      costIdr: formData.get("costIdr") || 0,
      trackStock: formData.get("trackStock"),
      stockQuantity: formData.get("stockQuantity") || 0,
      lowStockThreshold: formData.get("lowStockThreshold") || 5,
      isAvailable: formData.get("isAvailable"),
      isFeatured: formData.get("isFeatured"),
      sortOrder: formData.get("sortOrder") || 0,
    });
    if (!parsed.success) {
      const back = typeof formData.get("id") === "string" && formData.get("id") ? `/products/${formData.get("id")}` : "/products/new";
      notice(back, firstIssue(parsed.error), "error");
    }

    if (!parsed.data.id) await assertQuota(context, "product");
    const supabase = await createServerSupabase();

    let imagePath = formData.get("currentImagePath");
    let imagePathValue = typeof imagePath === "string" && imagePath ? imagePath : null;
    const removeImage = formData.get("removeImage") === "on";
    if (removeImage) imagePathValue = null;

    const image = formData.get("image");
    if (image instanceof File && image.size > 0) {
      const uploaded = await uploadProductImage(context.tenant.id, image);
      if ("error" in uploaded) {
        const back = parsed.data.id ? `/products/${parsed.data.id}` : "/products/new";
        notice(back, uploaded.error, "error");
      }
      imagePathValue = uploaded.path;
    }

    const payload = {
      category_id: parsed.data.categoryId ?? null,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      price_idr: parsed.data.priceIdr,
      cost_idr: parsed.data.costIdr,
      sku: parsed.data.sku || null,
      image_path: imagePathValue,
      is_available: parsed.data.isAvailable,
      is_featured: parsed.data.isFeatured,
      track_stock: parsed.data.trackStock,
      stock_quantity: parsed.data.trackStock ? parsed.data.stockQuantity ?? 0 : null,
      low_stock_threshold: parsed.data.lowStockThreshold ?? 5,
      sort_order: parsed.data.sortOrder,
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.id) {
      const { data, error } = await supabase
        .from("products")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", context.tenant.id)
        .select("id")
        .maybeSingle();
      if (error || !data) notice(`/products/${parsed.data.id}`, "Produk gagal disimpan.", "error");

      await writeAuditLog({
        actorUserId: context.user.id,
        tenantId: context.tenant.id,
        action: "product.updated",
        targetType: "product",
        targetId: parsed.data.id,
        metadata: { name: parsed.data.name, price_idr: parsed.data.priceIdr },
      });
      revalidatePath("/products");
      revalidatePath(`/products/${parsed.data.id}`);
      notice(`/products/${parsed.data.id}`, "Produk diperbarui.");
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert({ tenant_id: context.tenant.id, ...payload })
        .select("id")
        .single();
      if (error || !data) notice("/products/new", "Produk gagal dibuat.", "error");

      await writeAuditLog({
        actorUserId: context.user.id,
        tenantId: context.tenant.id,
        action: "product.created",
        targetType: "product",
        targetId: data.id,
        metadata: { name: parsed.data.name, price_idr: parsed.data.priceIdr },
      });
      revalidatePath("/products");
      notice("/products", "Produk dibuat. Tambahkan opsi jika diperlukan.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    const back = typeof formData.get("id") === "string" && formData.get("id") ? `/products/${formData.get("id")}` : "/products/new";
    notice(back, errorMessage(error), "error");
  }
}

export async function toggleProductAvailabilityAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const id = String(formData.get("id") ?? "");
    const next = formData.get("next") === "true";
    const supabase = await createServerSupabase();
    const { error } = await supabase
      .from("products")
      .update({ is_available: next, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("tenant_id", context.tenant.id);
    if (error) notice("/products", "Status produk gagal diubah.", "error");
    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "product.availability_changed",
      targetType: "product",
      targetId: id,
      metadata: { is_available: next },
    });
    revalidatePath("/products");
    notice("/products", next ? "Produk ditandai tersedia." : "Produk ditandai tidak tersedia.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/products", errorMessage(error), "error");
  }
}

export async function updateStockAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const id = String(formData.get("id") ?? "");
    const raw = Number(formData.get("stockQuantity"));
    if (!Number.isFinite(raw) || raw < 0) notice("/inventory", "Jumlah stok tidak valid.", "error");

    const supabase = await createServerSupabase();
    const { error } = await supabase
      .from("products")
      .update({ stock_quantity: Math.round(raw * 1000) / 1000, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("tenant_id", context.tenant.id)
      .eq("track_stock", true);
    if (error) notice("/inventory", "Stok gagal diperbarui.", "error");

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "inventory.stock_set",
      targetType: "product",
      targetId: id,
      metadata: { stock_quantity: raw },
    });
    revalidatePath("/inventory");
    revalidatePath("/products");
    notice("/inventory", "Stok diperbarui.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    notice("/inventory", errorMessage(error), "error");
  }
}
