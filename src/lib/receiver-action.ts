"use server";
import { createHash, randomBytes, createPrivateKey } from "node:crypto";
import { requireSuperAdmin } from "@/lib/auth";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { billingConfig } from "@/lib/payments/billing";
import { normalizePem } from "@/lib/payments/binderpay";
import { rateLimit } from "@/lib/rate-limit";
import { readStatic } from "./receiver-qr";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { releaseHash } from "./receiver-release";
export async function publishReceiver(form: FormData) {
  const { user } = await requireSuperAdmin();
  const file = form.get("apk");
  if (!(file instanceof File) || file.size > 1000000)
    return { error: "Pilih APK resmi." };
  const bytes = Buffer.from(await file.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== releaseHash)
    return { error: "APK tidak sesuai dengan rilis web ini." };
  const { error } = await createAdminClient().rpc("publish_receiver", {
    a: user.id,
    h: releaseHash,
    encoded: bytes.toString("base64"),
  });
  revalidatePath("/super-admin/merchant");
  return { error: error ? "Gagal menyimpan APK." : "", code: "" };
}
const schema = z.object({
  op: z.enum([
    "allow",
    "deny",
    "pair",
    "unlink",
    "qr",
    "approve",
    "personal",
    "default",
  ]),
  slug: z.string().max(120),
  revision: z.string().uuid().nullable(),
  payload: z.string().max(2048).optional(),
  partner: z.string().trim().min(2).max(120).optional(),
  key: z.string().max(8192).optional(),
  confirm: z.literal("on").optional(),
});
export async function updateReceiver(form: FormData) {
  const input = schema.safeParse({
    ...Object.fromEntries(form),
    revision: form.get("revision") || null,
  });
  if (!input.success) return { error: "Periksa data dan coba lagi." };
  const f = input.data;
  const platform = ["allow", "deny", "approve"].includes(f.op);
  const ctx = platform ? null : await requireTenantAdmin();
  const a = ctx ? ctx.user.id : (await requireSuperAdmin()).user.id;
  const db = createAdminClient();
  const { data: shop } = await db
    .from("tenants")
    .select("id")
    .eq("slug", f.slug)
    .single();
  if (
    !shop ||
    (ctx &&
      (ctx.tenant.id !== shop.id ||
        (!ctx.access.canWrite && !["unlink", "default"].includes(f.op)))) ||
    !rateLimit("receiver:" + a, 20, 60000).ok
  )
    return { error: "Akses ditolak atau batas perubahan tercapai." };
  const code =
    f.op === "pair" ? randomBytes(6).toString("hex").toUpperCase() : "";
  let details = {};
  if (code)
    details = { digest: createHash("sha256").update(code).digest("hex") };
  if (f.op === "qr") {
    try {
      details = { merchant: readStatic(f.payload || ""), payload: f.payload };
    } catch {
      return {
        error: "Gunakan QRIS statis Indonesia yang valid tanpa nominal.",
      };
    }
  }
  if (f.op === "approve") {
    try {
      const base = billingConfig();
      if (
        !f.confirm ||
        !base ||
        !f.partner ||
        f.partner === base.partnerId ||
        !f.key
      )
        throw Error();
      const key = normalizePem(f.key, "PRIVATE");
      const k = createPrivateKey(key),
        opts = { type: "pkcs8", format: "pem" } as const;
      if (
        k.asymmetricKeyType !== "rsa" ||
        k.export(opts) === createPrivateKey(base.privateKey).export(opts)
      )
        throw Error();
      details = { partner: f.partner, key };
    } catch {
      return {
        error: "Periksa persetujuan dan kredensial proyek merchant langsung.",
      };
    }
  }
  const { error } = await db.rpc("receiver_admin", {
    a,
    t: shop.id,
    op: f.op,
    expected: f.revision,
    details,
  });
  if (error)
    return {
      error:
        "Belum tersimpan. Muat ulang dan periksa proyek, izin QRIS, perangkat serta maintenance.",
    };
  revalidatePath(platform ? "/super-admin/merchant" : "/pembayaran");
  return { code };
}
