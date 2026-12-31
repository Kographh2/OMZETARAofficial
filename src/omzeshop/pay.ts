"use server";
import { actor } from "./server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import {
  billingConfig,
  merchantAccess,
  issueBillingCode,
} from "@/lib/payments/billing";
import { createBinderPayQris } from "@/lib/payments/binderpay";
import { rateLimit } from "@/lib/rate-limit";
const uuid = z.string().uuid();
const params = z.object({ store: uuid, key: uuid, sale: uuid }).strict();
async function retailBarcode(channel: string, code: string) {
  const barcode =
    channel === "QRIS"
      ? undefined
      : await import("bwip-js/node")
          .then(
            async ({ default: b }) =>
              "data:image/png;base64," +
              (
                await b.toBuffer({
                  bcid: "code128",
                  text: code,
                  scale: 4,
                  height: 18,
                  paddingwidth: 14,
                  paddingheight: 3,
                  backgroundcolor: "FFFFFF",
                })
              ).toString("base64"),
          )
          .catch(() => undefined);

  return barcode;
}
export async function requestQR(
  input: unknown,
): Promise<
  | { error: string }
  | {
      code: string;
      channel: string;
      fee: number;
      barcode?: string;
      amount: number;
      expires: string;
    }
> {
  const parsed = params.safeParse(input);
  if (!parsed.success) return { error: "Periksa nominal dan pesanan." };
  const a = await actor(false);
  if (!a) return { error: "Masuk kembali untuk membayar." };
  if (!rateLimit("shop-qr:" + a, 12, 60000).ok)
    return { error: "Tunggu sebentar sebelum mencoba lagi." };
  const config = billingConfig();
  if (config?.environment !== "production")
    return { error: "Pembayaran produksi belum tersedia." };
  const db = createAdminClient();
  const m = parsed.data;
  const { data, error } = await db.rpc("shop_checkout_prepare", {
    a,
    t: m.store,
    sale_id: m.sale,
    request_key: m.key,
    main_partner: config.partnerId,
  });
  if (error || !data)
    return {
      error:
        error?.message === "PENDING_QR"
          ? "Tagihan sedang diperiksa atau kedaluwarsa. Jangan bayar dua kali."
          : error?.message === "ORDER"
            ? "Periksa kembali status pesanan."
            : "Kanal pembayaran toko belum tersedia.",
    };
  if (data.code)
    return {
      code: data.code,
      channel: data.channel,
      barcode: await retailBarcode(data.channel, data.code),
      fee: data.fee,
      amount: data.amount,
      expires: data.expires,
    };
  try {
    const access = await merchantAccess(db, data.merchant, null, true);
    if (
      !access ||
      access.main !== data.main ||
      (data.channel === "QRIS" ? !access.qris : !access.retail) ||
      !access.config ||
      access.config.partnerId !== data.partner ||
      access.config.environment !== "production"
    )
      throw Error();
    if (data.channel !== "QRIS") {
      if (!["ALFAMART", "INDOMARET"].includes(data.channel)) throw Error();
      const details = await issueBillingCode(
        access.config,
        data.channel,
        m.sale,
        data.ref,
        data.amount,
      );
      const saved = await db.rpc("shop_retail_issue", {
        a,
        reference: data.ref,
        content: details.code,
        contract_in: details.contract,
        total: details.expected,
        cost: details.fee,
        expiry: details.expires,
      });
      if (saved.error || saved.data !== true) throw Error();
      return {
        code: details.code,
        barcode: await retailBarcode(data.channel, details.code),
        amount: details.expected,
        channel: data.channel,
        expires: details.expires,
        fee: details.fee,
      };
    }
    const intent = await createBinderPayQris(
      {
        orderId: m.sale,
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
    return {
      amount: data.amount,
      expires,
      code: intent.qrContent,
      channel: "QRIS",
      fee: 0,
    };
  } catch {
    return {
      error:
        "Tagihan belum dapat diterbitkan. Periksa riwayat sebelum membayar kembali.",
    };
  }
}

const topup = z
  .object({
    key: uuid,
    amount: z.number().int().min(10000).max(1000000),
    channel: z.enum(["QRIS", "ALFAMART", "INDOMARET"]),
  })
  .strict();
export async function accountTopup(input: unknown) {
  const params = topup.safeParse(input);
  const a = await actor(false);
  const cfg = billingConfig();
  if (
    !a ||
    !params.success ||
    !rateLimit("omzepay:" + a, 8, 60000).ok ||
    cfg?.environment !== "production"
  )
    return { error: "Periksa akun, nominal dan ketersediaan pembayaran." };
  const { key, amount, channel } = params.data;
  const db = createAdminClient();
  const { data: x, error } = await db.rpc("omzepay_begin", {
    a,
    k: key,
    n: amount,
    ch: channel,
    issuer: cfg.partnerId,
    hint: null,
  });
  if (error || !x?.id)
    return {
      error:
        error?.message === "HOLD"
          ? "Buka tagihan aktif di riwayat sebelum mengisi saldo lagi."
          : "Isi saldo belum tersedia. Periksa riwayat.",
    };
  if (!x.new) return { id: x.id as string };
  try {
    const i: string = x.id;
    let details;
    if (channel === "QRIS") {
      const ref = "OPQ" + i;
      const qr = await createBinderPayQris(
        {
          orderId: i,
          tenantId: a,
          amountIdr: x.amount,
          method: "qris",
          providerReference: ref,
          idempotencyKey: i,
        },
        cfg,
      );
      if (!qr.qrContent || !qr.contractId || qr.providerReference !== ref)
        throw Error();
      details = {
        code: qr.qrContent,
        contract: qr.contractId,
        expected: qr.providerAmountIdr,
        fee: qr.feeAmountIdr ?? 0,
        expires: qr.expiresAt.toISOString(),
      };
    } else
      details = await issueBillingCode(cfg, channel, i, "OPR" + i, x.amount);
    const result = await db.rpc("omzepay_issue", {
      a,
      i,
      content: details.code,
      contract_in: details.contract,
      total: details.expected,
      cost: details.fee,
      expiry: details.expires,
    });
    if (result.error || result.data !== true) throw Error();
    return { id: i };
  } catch {
    return {
      error:
        "Tagihan sedang diperiksa. Jangan bayar dua kali. Periksa riwayat.",
    };
  }
}
export async function accountTicket(i: string) {
  const a = await actor(false);
  if (
    !a ||
    !uuid.safeParse(i).success ||
    !rateLimit("ticket:" + a, 20, 60000).ok
  )
    return null;
  const { data: x } = await createAdminClient().rpc("omzepay_ticket", { a, i });
  if (!x) return null;
  const barcode = await retailBarcode(x.channel, x.code);
  return {
    channel: String(x.channel),
    amount: Number(x.total),
    fee: Number(x.fee),
    expires: String(x.expires),
    barcode,
    code: String(x.code),
  };
}
