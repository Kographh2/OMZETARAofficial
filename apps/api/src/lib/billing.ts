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
export function billingConfig() {
  const base = getBinderPayConfig();
  if (
    !base ||
    base.baseUrl !==
      (base.environment === "production"
        ? "https://api.binderpay.id"
        : "https://api-sandbox.binderpay.id")
  )
    return null;
  return base;
}

export async function channelCare(db:SupabaseClient){
 const {data,error}=await db.from("channel_maintenance").select("qris,va,retail").single()
 return error||!data?{qris:true,va:true,retail:true}:{qris:!!data.qris,va:!!data.va,retail:!!data.retail}
}

export async function merchantAccess(db:SupabaseClient,t:string,b:string|null=null,withKey=false){
 const base=billingConfig()
 if(!base || !z.string().uuid().safeParse(t).success)return null
 const {data,error}=await db.rpc("payment_channels",{t,b,with_key:withKey})
 if(error||!data||(!data.main&&(!data.partner||(withKey&&!data.key)||data.partner===base.partnerId)))return null
 const care=await channelCare(db)
 const flags={retail:data.va===true&&!care.retail,qris:data.qris===true&&!care.qris,va:data.va===true&&!care.va,main:data.main===true,care}
 const config=withKey?(data.main?base:{...base,partnerId:String(data.partner),privateKey:normalizePem(data.key,"PRIVATE")}):null
 const personal=Boolean(b && data.personal_partner && flags.qris)
 if(personal && (data.personal_partner===base.partnerId || (withKey&&!data.personal_secret)))return null
 const qrConfig=personal&&withKey?{...base,partnerId:String(data.personal_partner),privateKey:normalizePem(data.personal_secret,"PRIVATE")}:config
 return {...flags,config,qrConfig,personal,environment:base.environment}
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
  branch:string|null=null,
) {
  const ch = order ? banks.parse(channel) : channels.parse(channel);
  if(!order&&ch!=="FREE"){
    const care=await channelCare(db)
    if(care[ch==="QRIS"?"qris":banks.safeParse(ch).success?"va":"retail"])throw Error("CHANNEL_MAINTENANCE")
  }
  const access=order?await merchantAccess(db,t,branch,true):null
  const config = order?(access?.va?access.config:null):billingConfig();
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
    details = { ...base, ...await issueBillingCode(config, ch, i, ref, x.amount) };
  }
  const saved = await db.rpc("billing_ready", { i, details });
  if (saved.error) throw Error("SAVE");
  return { ...x, ...details, state: "pending" };
}

// Shared OMZETARA VA/retail adapter. The caller supplies a persisted server reference.
export async function issueBillingCode(
  config: NonNullable<ReturnType<typeof billingConfig>>,
  ch: string, i: string, ref: string, amount: number,
) {
    const result = await binderPayRequest(
      "/v1.0/transfer-va/create-va",
      {
        virtualAccountName: "OMZETARA " + i.slice(0, 8),
        trxId: ref,
        totalAmount: { value: String(amount), currency: "IDR" },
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
      ![amount, amount + fee].includes(v.totalAmount.value) ||
      Date.parse(v.expiredDate) <= Date.now()
    )
      throw Error("MISMATCH");
    return {
      expected: v.totalAmount.value,
      fee,
      code: v.virtualAccountNo,
      contract: v.additionalInfo.contractId,
      expires: v.expiredDate,
    };
}
