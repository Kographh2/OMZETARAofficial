"use server";
import { headers } from "next/headers";
import { randomUUID } from "crypto";
import { z } from "zod";
import { actor, shopAuth, readShop } from "./server";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import { categories, sections, type Data } from "./model";
import { getPublicSupabaseConfig } from "@/lib/config";
import sharp from "sharp";
const id = z.string().uuid(),
  money = z.number().int().min(0).max(1e12),
  name = z.string().trim().min(2).max(90),
  city = name.max(60),
  description = z.string().trim().max(1000),
  percent = z.number().int().min(0).max(100);
const shop = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("accountWithdraw"),
    key: id,
    amount: money.min(10000).max(1000000),
    bank: z
      .string()
      .trim()
      .regex(/^[A-Za-z .-]{2,36} [0-9]{4}$/),
  }),
  z.object({
    op: z.literal("rate"),
    invoice: id,
    item: id,
    score: z.number().int().min(1).max(5),
    note: z.string().trim().max(400),
  }),
  z.object({ op: z.literal("avatar"), remove: z.boolean() }),
  z.object({
    op: z.literal("profile"),
    name,
    city,
    phone: z.string().regex(/^\+?[0-9]{8,16}$/),
    postcode: z.string().regex(/^\d{5}$/),
    address: name.min(8).max(350),
  }),
  z.object({
    op: z.literal("store"),
    name,
    city,
    description,
    slug: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{2,48}$/)
      .refine((s) => !sections.includes(s)),
  }),
  z.object({
    op: z.literal("product"),
    id: id.optional(),
    name,
    description,
    category: z.enum(categories),
    image: z.string().max(600),
    price: money.min(100).max(1e8),
    grams: money.min(1).max(50000),
    discount: percent,
    stock: money.max(100000),
    before: money,
    visible: z.boolean(),
  }),
  z.object({
    op: z.literal("buy"),
    method: z.enum(["omzepay", "qris", "alfamart", "indomaret"]),
    id,
    key: id,
    expected: money,
    carrier: z.enum(["JNE", "J&T", "Lokal"]),
    items: z
      .array(z.object({ id, qty: money.min(1).max(99) }))
      .min(1)
      .max(50)
      .refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length),
  }),
  z.object({
    op: z.literal("withdraw"),
    key: id,
    amount: money.min(1),
  }),
  z.object({
    op: z.literal("ship"),
    id,
    tracking: z.string().trim().max(64).default(""),
  }),
  z.object({
    op: z.literal("gps"),
    id,
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  z.object({ op: z.enum(["cancel", "finish"]), id }),
]);
const admin = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("walletSettings"),
    expected: id,
    topup: z.boolean(),
    payout: z.boolean(),
    confirmed: z.boolean(),
  }),
  z.object({
    op: z.literal("accountProcess"),
    id,
    step: z.enum(["approve", "reject", "sent"]),
    ref: z.string().trim().max(80).optional(),
  }),
  z.object({
    op: z.literal("bind"),
    id,
    merchant: id,
  }),
  z.object({
    op: z.enum(["block", "approve", "rider"]),
    id,
    enabled: z.boolean(),
  }),
  z.object({ op: z.enum(["payapprove", "reject"]), id }),
  z.object({
    op: z.literal("sent"),
    id,
    ref: z.string().trim().min(5).max(80),
  }),
  z.object({ op: z.literal("assign"), id, courier: id }),
  z.object({
    op: z.literal("rules"),
    jne: money.min(1).max(1e6),
    jnt: money.min(1).max(1e6),
    local_rate: money.min(1).max(1e6),
    promo: percent,
    cap: money.max(1e8),
    budget: money,
    before: money,
  }),
]);
type Reply = { error?: string; id?: string; data?: Data };
const unavailable = "OMZESHOP belum tersambung. Coba lagi nanti.";
export async function authAction(
  email: string,
  code: string,
  mode: "send" | "verify" | "logout" | "login",
): Promise<Reply> {
  if (!z.enum(["send", "verify", "logout", "login"]).safeParse(mode).success)
    return { error: "Periksa permintaan." };
  const auth = await shopAuth();
  if (mode === "logout") {
    await auth.auth.signOut({ scope: "local" });
    return {};
  }
  const e = z.string().email().max(254).safeParse(email);
  if (
    !e.success ||
    !rateLimit(
      requestKeyFromHeaders(
        await headers(),
        "shop:" + (mode === "login" ? "send" : mode),
      ),
      mode === "send" || mode === "login" ? 4 : 12,
      60000,
    ).ok
  )
    return { error: "Periksa email atau coba lagi dalam satu menit." };
  if (mode === "send" || mode === "login") {
    const { error } = await auth.auth.signInWithOtp({
      email: e.data,
      options: { shouldCreateUser: mode === "send" },
    });
    return error
      ? { error: "Kode belum terkirim. Periksa email dan coba lagi nanti." }
      : {};
  }
  if (
    !z
      .string()
      .regex(/^\d{6,10}$/)
      .safeParse(code).success
  )
    return { error: "Periksa kode email." };
  const { data, error } = await auth.auth.verifyOtp({
    email: e.data,
    token: code,
    type: "email",
  });
  if (error || !data.user)
    return { error: "Kode salah atau sudah kedaluwarsa." };
  const joined = await createAdminClient().rpc("shop_run_v1", {
    a: data.user.id,
    op: "join",
    p: {},
  });
  if (joined.error) {
    await auth.auth.signOut({ scope: "local" });
    return { error: "Akun tidak dapat masuk. Periksa akses OMZESHOP." };
  }
  return {};
}
export async function refreshShop(staff = false): Promise<Reply> {
  if (typeof staff !== "boolean") return { error: unavailable };
  const data = await readShop(staff);
  return data ? { data } : { error: unavailable };
}
export async function changeShop(input: unknown, file?: File): Promise<Reply> {
  const x = shop.safeParse(input),
    staff = !x.success;
  const parsed = x.success ? x : admin.safeParse(input);
  if (!parsed.success)
    return { error: "Periksa isian, format, dan batas nilai." };
  const p = parsed.data;
  const a = await actor(staff);
  if (!a) return { error: "Masuk kembali untuk melanjutkan." };
  if (!rateLimit("shop:" + a + ":" + p.op, p.op === "gps" ? 30 : 20, 60000).ok)
    return { error: "Tunggu sebentar sebelum mencoba lagi." };
  const db = createAdminClient();
  if (p.op === "walletSettings") {
    const { expected, topup, payout, confirmed } = p;
    const { data, error } = await db.rpc("omzepay_settings", {
      a,
      expected,
      topup,
      payout,
      confirmed,
    });
    return data === true && !error
      ? {}
      : {
          error:
            error?.message === "STALE"
              ? "Pengaturan telah berubah. Muat ulang sebelum menyimpan."
              : "Periksa persetujuan dan akses pengaturan saldo.",
        };
  }
  if (p.op === "accountWithdraw") {
    const { data, error } = await db.rpc("omzepay_begin", {
      a,
      k: p.key,
      n: p.amount,
      ch: "BANK",
      issuer: null,
      hint: p.bank,
    });
    return error || !data?.id
      ? {
          error:
            error?.message === "BALANCE"
              ? "Saldo akun tidak cukup."
              : "Penarikan tidak tersedia atau masih ada transaksi dalam pemeriksaan.",
        }
      : { id: data.id };
  }
  if (p.op === "accountProcess") {
    const { data, error } = await db.rpc("omzepay_process", {
      a,
      i: p.id,
      step: p.step,
      reference: p.ref ?? null,
    });
    return error || data !== true
      ? {
          error:
            "Periksa status, hak petugas dan referensi transfer. Jangan ulangi transfer.",
        }
      : {};
  }
  if (p.op === "rate") {
    const { invoice, item, score, note } = p;
    const { error } = await db.rpc("shop_rate", {
      a,
      invoice,
      item,
      score,
      note,
    });
    if (!error) return {};
    return {
      error:
        error.code === "23505"
          ? "Produk ini sudah dinilai untuk pesanan tersebut."
          : error.code === "42501"
            ? "Hanya pembeli yang sudah menerima produk ini yang bisa menilai."
            : "Penilaian belum tersimpan. Coba lagi nanti.",
    };
  }
  if (p.op === "avatar") {
    const state = await readShop(false);
    if (!state?.me || state.blocked) return { error: "Akun tidak tersedia." };
    const table = db.from("shop_avatars");
    if (p.remove) {
      const result = await table.delete().eq("account_id", a);
      return result.error ? { error: "Foto tidak dapat dihapus." } : {};
    }
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 3 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    )
      return { error: "Pilih JPG, PNG atau WebP hingga 3 MB." };
    const photo = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 20000000,
    });
    const meta = await photo.metadata().catch(() => null);
    if (!meta?.format || !["png", "jpeg", "webp"].includes(meta.format))
      return { error: "Format foto tidak didukung." };
    const bytes = await photo
      .rotate()
      .resize(256, 256, { fit: "cover" })
      .webp({ quality: 83 })
      .toBuffer()
      .catch(() => null);
    if (!bytes) return { error: "Foto tidak terbaca." };
    const result = await table.upsert({
      account_id: a,
      image: bytes.toString("base64"),
    });
    return result.error
      ? { error: "Foto gagal disimpan. Periksa konfigurasi profil." }
      : {};
  }
  let uploaded = "";
  if (p.op === "product") {
    const prefix =
      getPublicSupabaseConfig()!.url +
      "/storage/v1/object/public/shop-products/" +
      a +
      "/";
    if (file instanceof File && file.size) {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 3 * 1024 * 1024
      )
        return { error: "Gunakan JPG, PNG atau WebP hingga 3 MB." };
      const state = await readShop(false);
      if (!state?.mine || state.blocked)
        return { error: "Toko tidak tersedia." };
      const bytes = await sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 20000000,
      })
        .rotate()
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer()
        .catch(() => null);
      if (!bytes) return { error: "Foto tidak terbaca." };
      uploaded = a + "/" + randomUUID() + ".webp";
      const bucket = db.storage.from("shop-products");
      if (
        (await bucket.upload(uploaded, bytes, { contentType: "image/webp" }))
          .error
      )
        return { error: "Gagal mengunggah foto." };
      p.image = bucket.getPublicUrl(uploaded).data.publicUrl;
    } else if (
      !p.image.startsWith(prefix) ||
      !/^[-0-9a-f]{36}\.webp$/.test(p.image.slice(prefix.length))
    )
      return { error: "Pilih foto produk." };
  }
  const { data, error } = await db.rpc("shop_run_v1", { a, op: p.op, p });
  if (error) {
    if (uploaded) await db.storage.from("shop-products").remove([uploaded]);
    const reasons: Record<string, string> = {
      SELF: "Gunakan akun pembeli lain untuk memesan di toko milik Anda.",
      ALREADY_LINKED: "Toko sudah terhubung. Muat ulang untuk melihat status.",
      BANK: "Lengkapi atau periksa rekening di pengaturan OMZETARA terlebih dahulu.",
      BLOCKED: "Akun dibatasi. Hubungi admin untuk pemeriksaan.",
      LOGIN: "Sesi belanja berakhir. Silakan masuk kembali.",
      STORE: "Toko belum aktif atau tidak menerima pesanan.",
      QR_LIMIT: "Total tagihan harus Rp100 hingga Rp10.000.000.",
      DISABLED:
        "Metode pembayaran tidak tersedia. Muat ulang dan pilih metode aktif.",
      ORDER: "Periksa status pesanan terbaru.",
      CREDIT: "Saldo OMZEPAY di toko ini belum cukup.",
      PENDING: "Selesaikan pesanan sebelumnya dahulu.",
      ADDRESS: "Lengkapi alamat di Pengaturan.",
      CITY: "Kurir lokal hanya untuk kota yang sama.",
      STOCK: "Stok sudah berubah. Perbarui keranjang.",
      STALE: "Data berubah. Muat ulang dan periksa kembali.",
      WORKDAY:
        "Antrean hanya dapat diproses mulai H+1 hari kerja, Senin–Jumat.",
      FIFO: "Proses nomor antrean sebelumnya dahulu.",
      BALANCE: "Saldo tersedia tidak mencukupi.",
    };
    return {
      error:
        reasons[error.message] ||
        (error.code === "23505"
          ? "Alamat toko atau referensi sudah dipakai."
          : error.code === "42501"
            ? "Akses ditolak. Periksa peran akun dan status pesanan."
            : error.code === "PGRST202"
              ? "Modul toko belum terpasang. Hubungi admin."
              : "Perubahan belum tersimpan. Periksa data dan coba lagi."),
    };
  }
  return { id: data };
}
