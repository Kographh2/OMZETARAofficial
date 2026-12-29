"use server";
import { createHash, createPrivateKey } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { billingConfig } from "@/lib/payments/billing";
import { normalizePem } from "@/lib/payments/binderpay";
import { rateLimit } from "@/lib/rate-limit";

const input = z.object({
  mode: z.enum(["grant", "main", "direct", "store"]),
  slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
  branch: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  revision: z.string().uuid().optional(),
  qris: z.literal("on").optional(),
  va: z.literal("on").optional(),
  partner: z.string().trim().max(120).optional(),
  key: z.string().trim().max(8192).optional(),
  confirm: z.literal("on").optional(),
});
export async function saveMerchant(form: FormData) {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) throw Error("Data tidak valid");
  const f = parsed.data;
  const ctx = f.mode === "store" ? await requireTenantAdmin() : null;
  const actor = ctx ? ctx.user.id : (await requireSuperAdmin()).user.id;
  const path = ctx ? "/pembayaran" : "/super-admin/merchant";
  const base = path + "?shop=" + encodeURIComponent(f.slug) + "&result=";
  const db = createAdminClient();
  if (!rateLimit("merchant:" + actor, 30, 60000).ok) redirect(base + "limit");
  if (
    ctx &&
    (ctx.tenant.slug !== f.slug || ((f.qris || f.va) && !ctx.access.canWrite))
  )
    redirect(base + "denied");
  const { data: shop } = await db
    .from("tenants")
    .select("id")
    .eq("slug", f.slug)
    .maybeSingle();
  if (!shop || (ctx && shop.id !== ctx.tenant.id)) redirect(base + "denied");
  let branch = null;
  if (f.branch) {
    const { data } = await db
      .from("branches")
      .select("id")
      .eq("tenant_id", shop.id)
      .eq("is_active", true);
    branch = data?.find(
      (row) => createHash("sha256").update(row.id).digest("hex") === f.branch,
    )?.id;
    if (!branch) redirect(base + "denied");
  }
  let key = null;
  if (f.mode === "direct" || f.mode === "main") {
    const cfg = billingConfig();
    if (!cfg || !f.confirm) redirect(base + "config");
    if (f.mode === "direct") {
      try {
        if (!f.partner || !f.key || f.partner === cfg.partnerId) throw Error();
        key = normalizePem(f.key, "PRIVATE");
        const privateKey = createPrivateKey(key);
        if (
          privateKey.asymmetricKeyType !== "rsa" ||
          privateKey.export({ format: "pem", type: "pkcs8" }) ===
            createPrivateKey(cfg.privateKey).export({
              format: "pem",
              type: "pkcs8",
            })
        )
          throw Error();
      } catch {
        redirect(base + "config");
      }
    }
  }
  const { error } = await db.rpc("save_channels", {
    a: actor,
    t: shop.id,
    b: branch,
    mode: f.mode,
    q: !!f.qris,
    v: !!f.va,
    expected: f.revision ?? null,
    partner_in: f.mode === "direct" ? f.partner : null,
    key_in: key,
  });
  revalidatePath("/pembayaran");
  revalidatePath("/super-admin/merchant");
  redirect(
    base +
      (!error
        ? "ok"
        : error.code === "23505"
          ? "taken"
          : error.message.includes("STALE_CONFIG")
            ? "stale"
            : "failed"),
  );
}
