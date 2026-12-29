import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  binderPayRequest,
  createBinderPayQris,
  getBinderPayConfig,
  formatJakartaIso,
  normalizePem,
} from "./binderpay";
export const banks = z.enum(["PERMATA", "BRI", "MANDIRI", "BNI", "BNC"]);
export const channels = z.union([
  banks,
  z.enum(["QRIS", "ALFAMART", "INDOMARET", "FREE"]),
]);
export const money = z.object({
  currency: z.literal("IDR"),
  value: z
    .string()
    .regex(/^\d{1,14}(?:\.00)?$/)
    .transform(Number),
});
export function billingConfig(tenant?: string) {
  const base = getBinderPayConfig();
  if (
    !base ||
    base.baseUrl !==
      (base.environment === "production"
        ? "https://api.binderpay.id"
        : "https://api-sandbox.binderpay.id")
  )
    return null;
  if (tenant === undefined) return base;
  if (!z.string().uuid().safeParse(tenant).success) return null;
  // Only the merchant's own registered store can reuse its QRIS account.
  const ownStore = process.env.BINDERPAY_MERCHANT_TENANT_ID?.trim().toLowerCase();
  if (ownStore === tenant.toLowerCase()) return base;
  try {
    const map = JSON.parse(process.env.BINDERPAY_STORE_PROJECTS || "{}");
    const entry = z
      .object({ partnerId: z.string().min(1), privateKey: z.string().min(1) })
      .parse(map[tenant]);
    if (
      entry.partnerId === base.partnerId ||
      Object.values(map).filter(
        (v) => (v as typeof entry).partnerId === entry.partnerId,
      ).length !== 1
    )
      return null;
    return {
      ...base,
      partnerId: entry.partnerId,
      privateKey: normalizePem(entry.privateKey, "PRIVATE"),
    };
  } catch {
    return null;
  }
}
export const vaResult = z.object({
  responseCode: z.literal("2002700"),
  virtualAccountData: z.object({
    virtualAccountNo: z.string().min(3).max(64),
    trxId: z.string(),
    totalAmount: money,
    feeAmount: money.optional(),
    expiredDate: z.string().datetime({ offset: true }),
    additionalInfo: z.object({
      contractId: z.string().min(1),
      channel: z.string(),
    }),
  }),
});
export async function checkout(
  db: SupabaseClient,
  t: string,
  actor: string | null,
  plan: string | null,
  order: string | null,
  channel: string,
  quote: number,
) {
  const ch = order ? banks.parse(channel) : channels.parse(channel);
  const config = billingConfig(order ? t : undefined);
  if (ch !== "FREE" && !config) throw Error("UNAVAILABLE");
  const i = randomUUID();
  const { data: x, error } = await db.rpc("billing_start", {
    i,
    t,
    a: actor,
    plan,
    ord: order,
    ch,
    quote,
  });
  if (error || !x) throw Error("CHECKOUT");
  if (x.id !== i || ch === "FREE") return x;
  if (!config) throw Error("UNAVAILABLE");
  const ref = (ch === "QRIS" ? "OML" : "OMV") + i;
  const base = {
    partner: config.partnerId,
    live: config.environment === "production",
  };
  let details;
  if (ch === "QRIS") {
    const qr = await createBinderPayQris(
      {
        orderId: i,
        tenantId: t,
        providerReference: ref,
        amountIdr: x.amount,
        idempotencyKey: i,
        method: "qris",
      },
      { ...config, channelId: "QRIS" },
    );
    if (qr.providerAmountIdr !== x.amount) throw Error("AMOUNT");
    details = {
      ...base,
      expected: x.amount,
      code: qr.qrContent,
      fee: qr.feeAmountIdr,
      contract: qr.contractId,
      expires: qr.expiresAt.toISOString(),
    };
  } else {
    const result = await binderPayRequest(
      "/v1.0/transfer-va/create-va",
      {
        virtualAccountName: "OMZETARA " + i.slice(0, 8),
        trxId: ref,
        totalAmount: { value: String(x.amount), currency: "IDR" },
        virtualAccountTrxType: "C",
        expiredDate: formatJakartaIso(new Date(Date.now() + 3600000)),
        additionalInfo: { channel: ch },
      },
      { ...config, channelId: ch },
      i,
    );
    const v = vaResult.parse(result).virtualAccountData;
    const fee = v.feeAmount?.value ?? 0;
    if (
      v.trxId !== ref ||
      v.additionalInfo.channel !== ch ||
      ![x.amount, x.amount + fee].includes(v.totalAmount.value) ||
      Date.parse(v.expiredDate) <= Date.now()
    )
      throw Error("MISMATCH");
    details = {
      ...base,
      expected: v.totalAmount.value,
      fee,
      code: v.virtualAccountNo,
      contract: v.additionalInfo.contractId,
      expires: v.expiredDate,
    };
  }
  const saved = await db.rpc("billing_ready", { i, details });
  if (saved.error) throw Error("SAVE");
  return { ...x, ...details, state: "pending" };
}
