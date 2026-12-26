"use server";
import { getAppUrl } from "@/lib/config";
import type { Board } from "@/components/queue-live";
import { z } from "zod";
import { requireTenantAdmin, requireTenantContext } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";

export async function configureQueue(form: FormData) {
  const ctx = await requireTenantAdmin();
  const enabled = form.has("enabled");
  const promo=z.string().trim().max(1024).parse(form.get("promo"))
  if(/^https?:/i.test(promo)&&!/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+\.(png|jpe?g|webp|mp4|webm)$/i.test(promo))throw Error("Gunakan tautan media publik Supabase Storage.")
  if (
    (enabled && !ctx.access.canWrite) ||
    !rateLimit("queue-config:" + ctx.user.id, 20, 60000).ok
  )
    throw Error("Pengaturan tidak diizinkan");
  const { error } = await createAdminClient().rpc("queue_config", {
    p_actor: ctx.user.id,
    p_tenant: ctx.tenant.id,
    p_enabled: enabled,
    p_promo: promo,
  });
  if (error) throw Error("Pengaturan gagal disimpan");
  revalidatePath("/applications");
}
export async function runQueue(input: unknown) {
  const ctx = await requireTenantContext();
  const { branch, action, id } = z
    .object({
      branch: z.string().uuid().nullable(),
      action: z.enum(["read", "call", "finish"]),
      id: z.string().uuid().nullable(),
    })
    .strict()
    .parse(input);
  if (!ctx.access.canWrite || !rateLimit("queue:" + ctx.user.id, 100, 60000).ok)
    return null;
  const { data, error } = await createAdminClient().rpc("queue_control", {
    p_actor: ctx.user.id,
    p_tenant: ctx.tenant.id,
    p_branch: branch,
    p_action: action,
    p_id: id,
  });
  if (error) throw Error("Antrean tidak tersedia");
  return data as Board | null;
}
export async function customerQueue(branch: string | null) {
  const board = await runQueue({ branch, action: "read", id: null });
  if (!board) return null;
  return {
    ...board,
    menuBase: getAppUrl(),
    tickets: board.tickets.map(({ number, called }) => ({
      number,
      called,
      id: "",
      order: "",
      status: "",
    })),
  };
}
