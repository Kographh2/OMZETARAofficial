import { z } from "zod";
import { billingConfig, money } from "@/lib/payments/billing";
import {
  verifyBinderPayString,
  buildBinderPayStringToSign,
} from "@/lib/payments/binderpay";
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  BinderPayError,
  BINDERPAY_PROVIDER_ID,
  getBinderPayConfig,
  parseBinderPayWebhook,
  shouldIgnoreProviderStatusUpdate,
  verifyBinderPaySignature,
} from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;
const SUCCESS_BODY = { responseCode: "2005200", responseMessage: "Successful" };

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  try {
    return timingSafeEqual(Buffer.from(left), Buffer.from(right));
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const config = getBinderPayConfig();
  if (!config) {
    return NextResponse.json(
      {
        responseCode: "5035200",
        responseMessage: "BinderPay belum dikonfigurasi.",
      },
      { status: 503 },
    );
  }

  const limited = rateLimit(
    requestKeyFromHeaders(request.headers, "binderpay-webhook"),
    120,
    60_000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { responseCode: "4295200", responseMessage: "Terlalu banyak request." },
      { status: 429 },
    );
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { responseCode: "4135200", responseMessage: "Payload terlalu besar." },
      { status: 413 },
    );
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(null, { status: 400 });
  }
  const ref = payload?.trxId;
  const orderRetail = typeof ref==="string" && ref.startsWith("OSR");
  const shopRetail = orderRetail || (typeof ref==="string" && ref.startsWith("OPR"));
  if (typeof ref === "string" && (ref.startsWith("OMV") || shopRetail)) {
    const parsed = z
      .object({
        trxId: z.string(),
        virtualAccountNo: z.string(),
        paidAmount: money,
        additionalInfo: z.object({
          channel: z.string(),
          contractId: z.string(),
        }),
      })
      .safeParse(payload);
    const i = ref.slice(3),
      ts = request.headers.get("x-timestamp") || "",
      event = request.headers.get("x-external-id")?.trim();
    if (
      !parsed.success ||
      !z.string().uuid().safeParse(i).success ||
      !event ||
      !(Math.abs(Date.now() - Date.parse(ts)) <= 300000)
    )
      return new Response(null, { status: 400 });
    const db = createAdminClient();
    if(shopRetail){
      const v=parsed.data;
      const partner=request.headers.get("x-partner-id")?.trim();
      const cfg=billingConfig();
      if(!partner || !cfg || cfg.environment!=="production" || (!orderRetail && partner!==cfg.partnerId) ||
        !["ALFAMART","INDOMARET"].includes(v.additionalInfo.channel) ||
        !verifyBinderPayString(buildBinderPayStringToSign("POST","/v1.0/transfer-va/payment",rawBody,ts),request.headers.get("x-signature")||"",cfg))
        return new Response(null,{status:401});
      const {data,error}=await db.rpc(orderRetail?"shop_confirm_order":"omzepay_confirm",{
        ...(orderRetail?{reference:ref}:{i}),issuer:partner,received:v.paidAmount.value,
        event_key:createHash("sha256").update(rawBody).digest("hex"),outcome:"paid",
        ch:v.additionalInfo.channel,code_in:v.virtualAccountNo,contract_in:v.additionalInfo.contractId
      });
      if(error||data!==true)return new Response(null,{status:error?503:409});
      return NextResponse.json({responseCode:"2002500",responseMessage:"Successful"});
    }
    const { data: x } = await db
      .from("billing_orders")
      .select("partner")
      .eq("id", i)
      .maybeSingle();
    const cfg=x?.partner?billingConfig():null;
    if (
      !cfg ||
      cfg.environment !== "production" ||
      x?.partner !== request.headers.get("x-partner-id") ||
      !verifyBinderPayString(
        buildBinderPayStringToSign(
          "POST",
          "/v1.0/transfer-va/payment",
          rawBody,
          ts,
        ),
        request.headers.get("x-signature") || "",
        cfg,
      )
    )
      return new Response(null, { status: 401 });
    const v = parsed.data;
    const { error } = await db.rpc("billing_finish", {
      i,
      partner_in: x!.partner,
      event_in: event,
      received: v.paidAmount.value,
      contract_in: v.additionalInfo.contractId,
      code_in: v.virtualAccountNo,
      channel_in: v.additionalInfo.channel,
    });
    return error
      ? new Response(null, { status: 409 })
      : NextResponse.json({
          responseCode: "2002500",
          responseMessage: "Successful",
        });
  }
  const partnerId = request.headers.get("x-partner-id");
  if (!partnerId) {
    return NextResponse.json(
      { responseCode: "4015200", responseMessage: "Partner tidak valid." },
      { status: 401 },
    );
  }

  const signature = request.headers.get("x-signature");
  const timestamp = request.headers.get("x-timestamp");
  if (!verifyBinderPaySignature(rawBody, signature, timestamp, config)) {
    return NextResponse.json(
      { responseCode: "4015200", responseMessage: "Signature tidak valid." },
      { status: 401 },
    );
  }

  const suppliedEventId = request.headers.get("x-external-id")?.trim();
  const providerEventId =
    suppliedEventId ||
    `body:${Buffer.from(rawBody).toString("base64url").slice(0, 96)}`;

  let event;
  try {
    event = parseBinderPayWebhook(rawBody, providerEventId);
  } catch (error) {
    console.warn(
      "[binderpay] payload ditolak:",
      error instanceof BinderPayError ? error.code : "INVALID_PAYLOAD",
    );
    return NextResponse.json(
      { responseCode: "4005200", responseMessage: "Payload tidak valid." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if(event.providerReference.startsWith("OPQ")){
    const i=event.providerReference.slice(3);
    if(!z.string().uuid().safeParse(i).success || config.environment!=="production"||!billingConfig()||partnerId!==config.partnerId)return new Response(null,{status:403});
    if(!["paid","refunded"].includes(event.status))return NextResponse.json(SUCCESS_BODY);
    const amount=money.safeParse(payload.paidAmount??payload.totalAmount??payload.amount);
    if(!amount.success||amount.data.value!==event.amountIdr)return new Response(null,{status:400});
    const {data,error}=await admin.rpc("omzepay_confirm",{i,issuer:partnerId,received:event.amountIdr,event_key:createHash("sha256").update(rawBody).digest("hex"),outcome:event.status,ch:"QRIS",code_in:null,contract_in:payload.additionalInfo?.contractId??null});
    if(error||data!==true)return new Response(null,{status:error?503:409});
    return NextResponse.json(SUCCESS_BODY);
  }
  if (/^OSQ[a-f0-9]{32}$/.test(event.providerReference)) {
    if (config.environment !== "production" || !billingConfig()) return new Response(null,{status:403});
    if (!["paid","refunded"].includes(event.status)) return NextResponse.json(SUCCESS_BODY);
    const body=JSON.parse(rawBody)
    const amount=money.safeParse(body.paidAmount??body.totalAmount??body.amount)
    if(!amount.success||amount.data.value!==event.amountIdr)return new Response(null,{status:400})
    const {data,error}=await admin.rpc("shop_webhook",{
      reference:event.providerReference,issuer:partnerId.trim(),received:event.amountIdr,
      event_key:createHash("sha256").update(rawBody).digest("hex"),outcome:event.status
    })
    if(error||data!==true)return new Response(null,{status:error?503:409})
    return NextResponse.json(SUCCESS_BODY)
  }
  if(!safeEqual(partnerId.trim(),config.partnerId)){
    if(event.providerReference.startsWith("OML"))return new Response(null,{status:401})
    const {data:issued}=await admin.from("payments").select("metadata").eq("provider","binderpay").eq("provider_reference",event.providerReference).maybeSingle()
    if(issued?.metadata?.platform_partner!==createHash("sha256").update(partnerId).digest("hex"))return new Response(null,{status:401})
  }
  if (event.providerReference.startsWith("OML")) {
    if (event.status !== "paid") return NextResponse.json(SUCCESS_BODY);
    const amt = money.safeParse(
      payload.paidAmount ?? payload.totalAmount ?? payload.amount,
    );
    if (
      !suppliedEventId ||
      config.environment !== "production" ||
      !amt.success ||
      amt.data.value !== event.amountIdr
    )
      return new Response(null, { status: 400 });
    const { error } = await admin.rpc("billing_finish", {
      i: event.providerReference.slice(3),
      partner_in: partnerId,
      event_in: suppliedEventId,
      received: event.amountIdr,
      contract_in: null,
      code_in: null,
      channel_in: "QRIS",
    });
    return error
      ? new Response(null, { status: 409 })
      : NextResponse.json(SUCCESS_BODY);
  }
  const redacted = {
    event_id: event.providerEventId,
    provider_reference: event.providerReference,
    status: event.status,
    amount_idr: event.amountIdr || null,
    transaction_status: event.metadata.transaction_status ?? null,
    transaction_status_desc: event.metadata.transaction_status_desc ?? null,
    provider_tx_reference: event.metadata.provider_reference ?? null,
  };

  const { data: inserted, error: insertError } = await admin
    .from("payment_webhook_events")
    .insert({
      provider: BINDERPAY_PROVIDER_ID,
      provider_event_id: event.providerEventId,
      provider_reference: event.providerReference,
      processing_status: "received",
      redacted_payload: redacted,
    })
    .select("id, processing_status")
    .single();

  let webhookId = inserted?.id;
  if (insertError?.code === "23505") {
    const { data: existing } = await admin
      .from("payment_webhook_events")
      .select("id, processing_status")
      .eq("provider", BINDERPAY_PROVIDER_ID)
      .eq("provider_event_id", event.providerEventId)
      .maybeSingle();
    if (!existing) {
      return NextResponse.json(
        { responseCode: "5005200", responseMessage: "Webhook gagal dicatat." },
        { status: 500 },
      );
    }
    if (
      existing.processing_status === "processed" ||
      existing.processing_status === "ignored"
    ) {
      return NextResponse.json(SUCCESS_BODY);
    }
    webhookId = existing.id;
  } else if (insertError || !inserted) {
    console.error(
      "[binderpay] webhook insert gagal:",
      insertError?.message ?? "unknown",
    );
    return NextResponse.json(
      { responseCode: "5005200", responseMessage: "Webhook gagal dicatat." },
      { status: 500 },
    );
  }

  async function finish(
    status: "processed" | "ignored" | "failed",
    note: string,
  ) {
    if (!webhookId) return;
    await admin
      .from("payment_webhook_events")
      .update({
        processed_at: new Date().toISOString(),
        processing_status: status,
        redacted_payload: { ...redacted, result: note },
      })
      .eq("id", webhookId);
  }

  const { data: payment } = await admin
    .from("payments")
    .select(
      "id, tenant_id, order_id, provider, provider_reference, amount_idr, status, payment_method, metadata",
    )
    .eq("provider_reference", event.providerReference)
    .eq("provider", BINDERPAY_PROVIDER_ID)
    .maybeSingle();

  if (!payment) {
    console.warn(
      "[binderpay] pembayaran tidak ditemukan:",
      event.providerReference,
    );
    await finish("ignored", "PAYMENT_NOT_FOUND");
    return NextResponse.json(SUCCESS_BODY);
  }

  if (
    !payment.provider_reference ||
    !safeEqual(payment.provider_reference, event.providerReference)
  ) {
    await finish("ignored", "REFERENCE_MISMATCH");
    return NextResponse.json(SUCCESS_BODY);
  }

  if (payment.status === "refunded") {
    await finish("ignored", "REFUNDED_WINS");
    return NextResponse.json(SUCCESS_BODY);
  }

  const desktop = payment.metadata?.desktop_qris === true;
  // A later switch-off only stops new charges. Verify the binding recorded at issuance.
  const issuedHash=payment.metadata?.platform_partner
  if ((issuedHash && issuedHash!==createHash("sha256").update(partnerId).digest("hex")) ||
    (desktop && payment.metadata?.app_branch_id && payment.metadata.app_tenant_id!==payment.tenant_id) ||
    (payment.metadata?.environment && payment.metadata.environment!=="production") ||
    (desktop && !payment.metadata?.environment) || config.environment!=="production"){
    await finish("failed","ISSUER_MISMATCH")
    return new Response(null,{status:409})
  }
  const paymentAmount = Number(payment.amount_idr);
  if (event.status === "paid") {
    if (
      !Number.isFinite(event.amountIdr) ||
      event.amountIdr < paymentAmount ||
      ((desktop || issuedHash) &&
        event.amountIdr !==
          Number(payment.metadata?.qris?.provider_amount_idr ?? paymentAmount))
    ) {
      await finish("failed", "AMOUNT_MISMATCH");
      return NextResponse.json(
        { responseCode: "4095200", responseMessage: "Nominal tidak cocok." },
        { status: 409 },
      );
    }
    if (payment.status === "paid") {
      await finish("processed", "ALREADY_PAID");
      return NextResponse.json(SUCCESS_BODY);
    }

    const { error } = await admin.rpc("settle_order_payment", {
      p_tenant_id: payment.tenant_id,
      p_order_id: payment.order_id,
      p_payment_id: payment.id,
      p_provider: BINDERPAY_PROVIDER_ID,
      p_provider_reference: event.providerReference,
      p_payment_method: "qris",
      p_idempotency_key: `binderpay:${event.providerEventId}`,
      p_actor_user_id: null,
      p_metadata: {
        ...event.metadata,
        event_id: event.providerEventId,
        paid_amount_idr: event.amountIdr,
      },
    });
    if (error) {
      if (
        error.message.includes("ORDER_CANCELLED") ||
        error.message.includes("ORDER_NOT_FOUND") ||
        error.message.includes("PAYMENT_NOT_FOUND")
      ) {
        await finish("ignored", error.message.slice(0, 120));
        return NextResponse.json(SUCCESS_BODY);
      }
      console.error("[binderpay] settle gagal:", error.message);
      await finish("failed", error.message.slice(0, 120));
      return NextResponse.json(
        {
          responseCode: "5005200",
          responseMessage: "Gagal memproses pembayaran.",
        },
        { status: 500 },
      );
    }
    await finish("processed", "PAID");
    return NextResponse.json(SUCCESS_BODY);
  }

  if (payment.status === "paid" && event.status !== "refunded") {
    await finish("ignored", "PAID_WINS");
    return NextResponse.json(SUCCESS_BODY);
  }

  if (shouldIgnoreProviderStatusUpdate(payment.status, event.status)) {
    await finish("ignored", "STALE_STATUS");
    return NextResponse.json(SUCCESS_BODY);
  }

  const metadata =
    payment.metadata && typeof payment.metadata === "object"
      ? payment.metadata
      : {};
  const updatePayload = {
    status: event.status,
    metadata: {
      ...metadata,
      ...event.metadata,
      last_event_id: event.providerEventId,
    },
    updated_at: new Date().toISOString(),
  };
  const { error: updateError } =
    event.status === "refunded"
      ? await admin.from("payments").update(updatePayload).eq("id", payment.id)
      : await admin
          .from("payments")
          .update(updatePayload)
          .eq("id", payment.id)
          .neq("status", "paid");
  if (updateError) {
    await finish("failed", "PAYMENT_UPDATE_FAILED");
    return NextResponse.json(
      {
        responseCode: "5005200",
        responseMessage: "Gagal memperbarui pembayaran.",
      },
      { status: 500 },
    );
  }

  await finish("processed", `STATUS_${event.status.toUpperCase()}`);
  return NextResponse.json(SUCCESS_BODY);
}
