"use server";
import { actor } from "./server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { billingConfig, merchantAccess } from "@/lib/payments/billing";
import { createBinderPayQris } from "@/lib/payments/binderpay";
import { rateLimit } from "@/lib/rate-limit";
const uuid = z.string().uuid();
const params = z.union([
  z.object({ store: uuid, key: uuid, sale: uuid }).strict(),
  z
    .object({
      store: uuid,
      key: uuid,
      amount: z.number().int().min(10000).max(1000000),
    })
    .strict(),
]);
export async function requestQR(
  input: unknown,
): Promise<
  { error: string } | { qr: string; amount: number; expires: string }
> {
  const parsed = params.safeParse(input);
  if (!parsed.success) return { error: "Periksa nominal dan pesanan." };
  const a = await actor(false);
  if (!a) return { error: "Masuk kembali untuk membayar." };
  if (!rateLimit("shop-qr:" + a, 12, 60000).ok)
    return { error: "Tunggu sebentar sebelum mencoba lagi." };
  if (billingConfig()?.environment !== "production")
    return { error: "Pembayaran QRIS produksi belum tersedia." };
  const db = createAdminClient();
  const m = parsed.data;
  const { data, error } = await db.rpc("shop_prepare", {
    a,
    t: m.store,
    sale_id: "sale" in m ? m.sale : null,
    request_key: m.key,
    deposit: "amount" in m ? m.amount : null,
  });
  if (error || !data)
    return {
      error:
        error?.message === "PENDING_QR"
          ? "QRIS sedang diperiksa atau kedaluwarsa. Jangan bayar dua kali."
          : error?.message === "ORDER"
            ? "Periksa kembali status pesanan."
            : "QRIS belum tersedia untuk toko ini.",
    };
  if (data.qr)
    return { qr: data.qr, amount: data.amount, expires: data.expires };
  try {
    const access = await merchantAccess(db, data.merchant, null, true);
    if (
      !access?.qris ||
      access.main ||
      !access.config ||
      access.config.partnerId !== data.partner ||
      access.config.environment !== "production"
    )
      throw Error();
    const intent = await createBinderPayQris(
      {
        orderId: "sale" in m ? m.sale : m.key,
        tenantId: data.merchant,
        amountIdr: data.amount,
        method: "qris",
        providerReference: data.ref,
        idempotencyKey: data.ref,
      },
      access.config,
    );
    if (
      intent.providerReference !== data.ref ||
      intent.providerAmountIdr !== data.amount ||
      !intent.qrContent
    )
      throw Error();
    const expires = intent.expiresAt.toISOString();
    const stored = await db.rpc("shop_issue", {
      a,
      reference: data.ref,
      qr: intent.qrContent,
      expiry: expires,
    });
    if (stored.error || stored.data !== true) throw Error();
    return { amount: data.amount, expires, qr: intent.qrContent };
  } catch {
    return {
      error:
        "QRIS belum dapat diterbitkan. Periksa riwayat sebelum membayar kembali.",
    };
  }
}
