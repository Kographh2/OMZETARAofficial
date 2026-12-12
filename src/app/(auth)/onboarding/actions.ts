"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { isSupabaseConfigured, RESERVED_SLUGS } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { firstIssue, storeOnboardingSchema } from "@/lib/validation";
import { slugify } from "@/lib/utils";

function fail(message: string): never {
  redirect(`/onboarding?notif=${encodeURIComponent(message)}&kind=error`);
}

export async function createTenantAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) fail("Supabase belum dikonfigurasi.");
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const parsed = storeOnboardingSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  const slug = parsed.data.slug || slugify(parsed.data.name);
  if (slug.length < 3) fail("Tautan toko terlalu pendek. Isi slug minimal 3 karakter.");
  if (RESERVED_SLUGS.includes(slug)) fail("Tautan toko ini dicadangkan. Pilih slug lain.");

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("create_tenant_with_trial", {
    p_name: parsed.data.name,
    p_slug: slug,
    p_description: parsed.data.description ?? null,
  });

  if (error) {
    const message = error.message || "";
    if (message.includes("SLUG_TAKEN")) fail("Tautan toko sudah dipakai. Pilih slug lain.");
    if (message.includes("ALREADY_HAS_TENANT")) {
      redirect("/dashboard?notif=Akun+ini+sudah+memiliki+toko.&kind=info");
    }
    if (message.includes("INVALID_SLUG")) fail("Format slug tidak valid.");
    console.error("[onboarding] create tenant failed:", error.message);
    fail("Toko belum dapat dibuat. Coba lagi atau hubungi dukungan.");
  }

  revalidatePath("/", "layout");
  redirect("/dashboard?notif=Toko+berhasil+dibuat.+Lengkapi+menu+dan+pengaturan.&kind=success");
}
