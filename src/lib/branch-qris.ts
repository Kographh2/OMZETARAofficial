"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantAdmin } from "@/lib/tenant";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const setting = z
  .object({
    branchId: z.string().uuid(),
    enabled: z.boolean(),
  })
  .strict();

async function save(
  actor: string,
  tenant: string,
  branch: string,
  enabled: boolean,
  platform: boolean,
) {
  if (!rateLimit("branch-qris:" + actor, 40, 60000).ok)
    return { error: "Terlalu banyak perubahan. Coba lagi dalam satu menit." };
  const { error } = await createAdminClient().rpc("set_branch_app_qris", {
    p_actor: actor,
    p_tenant: tenant,
    p_branch: branch,
    p_enabled: enabled,
    p_platform: platform,
    p_bound: process.env.BINDERPAY_MERCHANT_TENANT_ID?.trim() || null,
  });
  if (error) {
    if (error.message.includes("OWNER_MISMATCH"))
      return {
        error:
          "Akses QRIS aplikasi belum diberikan untuk toko ini. Hubungi Admin OMZETARA.",
      };
    if (error.message.includes("INACTIVE_BRANCH"))
      return { error: "Periksa status cabang, admin toko, dan lisensi." };
    return { error: "Perubahan gagal. Periksa akses cabang dan coba kembali." };
  }
  revalidatePath("/applications");
  revalidatePath("/super-admin/api");
  return { enabled };
}

export async function setBranchQris(input: unknown) {
  const ctx = await requireTenantAdmin();
  const parsed = setting.safeParse(input);
  if (!parsed.success) return { error: "Pilihan cabang tidak valid." };
  if (parsed.data.enabled && !ctx.access.canWrite)
    return { error: "Lisensi toko tidak mengizinkan aktivasi." };
  return save(
    ctx.user.id,
    ctx.tenant.id,
    parsed.data.branchId,
    parsed.data.enabled,
    false,
  );
}

export async function setPlatformBranchQris(input: unknown) {
  const { user } = await requireSuperAdmin();
  const parsed = setting
    .extend({ tenantId: z.string().uuid() })
    .safeParse(input);
  if (!parsed.success) return { error: "Pilihan cabang tidak valid." };
  return save(
    user.id,
    parsed.data.tenantId,
    parsed.data.branchId,
    parsed.data.enabled,
    true,
  );
}
