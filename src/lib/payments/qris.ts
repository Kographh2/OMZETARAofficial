import "server-only";
import {merchantAccess} from "./billing";
import {onlineQrisNotice} from "@/lib/holiday-settlement";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import {
  BinderPayError,
  BINDERPAY_PROVIDER_ID,
  createBinderPayQris,
  createBinderPayReference,
  sha256Hex,
} from "@/lib/payments/binderpay";
import { describeBinderPayFailure } from "./failure";

export interface QrisDetails {
  content: string;
  url: string | null;
  expiresAt: string | null;
  providerAmountIdr: number | null;
  feeAmountIdr: number | null;
  contractId: string | null;
}

export interface PreparedQrisPayment {
  paymentId: string;
  providerReference: string;
  amountIdr: number;
  status: string;
  alreadyPaid: boolean;
  qris: QrisDetails;
}

export interface PreparedCashPayment {
  paymentId: string;
  amountIdr: number;
  status: string;
  alreadyPaid: boolean;
}

function qrisMetadata(
  qris: QrisDetails,
  source: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    source,
    qris: {
      content: qris.content,
      url: qris.url,
      expires_at: qris.expiresAt,
      provider_amount_idr: qris.providerAmountIdr,
      fee_amount_idr: qris.feeAmountIdr,
      contract_id: qris.contractId,
    },
    ...extra,
  };
}

export function qrisDetailsFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): QrisDetails | null {
  if (!metadata || typeof metadata !== "object") return null;
  const raw = metadata.qris;
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.content !== "string" || !value.content.trim()) return null;
  return {
    content: value.content,
    url: typeof value.url === "string" ? value.url : null,
    expiresAt: typeof value.expires_at === "string" ? value.expires_at : null,
    providerAmountIdr:
      typeof value.provider_amount_idr === "number" ? value.provider_amount_idr : null,
    feeAmountIdr:
      typeof value.fee_amount_idr === "number" ? value.fee_amount_idr : null,
    contractId: typeof value.contract_id === "string" ? value.contract_id : null,
  };
}

interface QrisPaymentRow {
  id: string;
  provider_reference: string | null;
  amount_idr: number;
  status: string;
  metadata: Record<string, unknown> | null;
}

const BLOCKING_PAYMENT_STATUSES = [
  "created",
  "awaiting_customer",
  "processing",
  "under_review",
  "paid",
  "refunded",
];

async function assertNoActiveOtherMethod(
  admin: ReturnType<typeof createAdminClient>,
  tenantId: string,
  orderId: string,
  otherMethod: "cash" | "qris",
): Promise<void> {
  const { data } = await admin
    .from("payments")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("order_id", orderId)
    .eq("payment_method", otherMethod)
    .in("status", BLOCKING_PAYMENT_STATUSES)
    .limit(1)
    .maybeSingle();
  if (data) {
    throw new BinderPayError(
      "PAYMENT_METHOD_CONFLICT",
      "Pesanan ini sudah memiliki pembayaran aktif dengan metode lain.",
    );
  }
}

export async function prepareQrisPayment(input: {
  tenantId: string;
  orderId: string;
  amountIdr: number;
  source: "self_order" | "pos";
  counterOnly?: boolean;
}): Promise<PreparedQrisPayment> {
  if(input.source==="self_order"&&!input.counterOnly&&onlineQrisNotice()){
    throw new BinderPayError("HOLIDAY_PAUSE","QRIS online dijeda. Bayar di kasir.");
  }
  const correlationId = randomUUID();
  let stage = "precheck";
  let existing: QrisPaymentRow | null = null;
  let reservedRef:string|undefined;
  let issuer:Record<string,unknown>={};
  const admin = createAdminClient();
  const idempotencyKey = `order:${input.orderId}:qris`;

  try {
    const {data:scope}=await admin.from("orders").select("branch_id,source").eq("tenant_id",input.tenantId).eq("id",input.orderId).single()
    const access=scope&&(scope.source!=="pos"||scope.branch_id)&&await merchantAccess(admin,input.tenantId,scope.source==="pos"?scope.branch_id:null,true)
    if(!access?.qris||!access.qrConfig)throw Error("QRIS_DISABLED")
    const config=access.qrConfig;
    if (!Number.isInteger(input.amountIdr) || input.amountIdr < 100) {
      throw new BinderPayError(
        "INVALID_AMOUNT",
        "Nominal QRIS minimal Rp100.",
      );
    }

    await assertNoActiveOtherMethod(admin, input.tenantId, input.orderId, "cash");
    const { data: existingData } = await admin
      .from("payments")
      .select("id, provider_reference, amount_idr, status, metadata")
      .eq("tenant_id", input.tenantId)
      .eq("order_id", input.orderId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    existing = existingData as QrisPaymentRow | null;

    if (existing) {
      if (existing.status === "paid") {
        const qris = qrisDetailsFromMetadata(existing.metadata);
        return {
          paymentId: existing.id,
          providerReference: existing.provider_reference ?? "",
          amountIdr: Number(existing.amount_idr),
          status: existing.status,
          alreadyPaid: true,
          qris:
            qris ?? {
              content: "",
              url: null,
              expiresAt: null,
              providerAmountIdr: null,
              feeAmountIdr: null,
              contractId: null,
            },
        };
      }

      const currentQris = qrisDetailsFromMetadata(existing.metadata);
      const expiry = currentQris?.expiresAt ? Date.parse(currentQris.expiresAt) : NaN;
      if (currentQris && Number.isFinite(expiry) && expiry > Date.now()) {
        return {
          paymentId: existing.id,
          providerReference: existing.provider_reference ?? "",
          amountIdr: Number(existing.amount_idr),
          status: existing.status,
          alreadyPaid: false,
          qris: currentQris,
        };
      }
    } else {
      stage = "payment_insert";
      const { data: inserted, error } = await admin
        .from("payments")
        .insert({
          tenant_id: input.tenantId,
          order_id: input.orderId,
          provider: BINDERPAY_PROVIDER_ID,
          provider_reference: null,
          idempotency_key: idempotencyKey,
          amount_idr: input.amountIdr,
          status: "created",
          payment_method: "qris",
          metadata: { source: input.source, personal: access.personal },
        })
        .select("id, provider_reference, amount_idr, status, metadata")
        .single();

      if (error?.code === "23505") {
        const { data: raced } = await admin
          .from("payments")
          .select("id, provider_reference, amount_idr, status, metadata")
          .eq("tenant_id", input.tenantId)
          .eq("order_id", input.orderId)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();
        existing = raced as QrisPaymentRow | null;
      } else if (error || !inserted) {
        throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran QRIS gagal dibuat.");
      } else {
        existing = inserted as QrisPaymentRow;
      }
    }

    if (!existing) {
      throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran QRIS gagal dibuat.");
    }

    stage = "reference_reserve";
    const providerReference = await createBinderPayReference(input.orderId);
    if(!["created","awaiting_customer","failed","expired"].includes(existing.status)||
       (existing.status==="created"&&existing.provider_reference))throw Error("PAYMENT_PENDING")
    issuer={source:input.source,personal:access.personal,platform_partner:sha256Hex(config.partnerId),environment:config.environment}
    const reservation = admin
      .from("payments")
      .update({
        provider: BINDERPAY_PROVIDER_ID,
        provider_reference: providerReference,
        status: "created",
        metadata:issuer,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("tenant_id", input.tenantId).eq("status",existing.status);
    const {data:reserved,error:reserveError}=await (existing.provider_reference
      ?reservation.eq("provider_reference",existing.provider_reference):reservation.is("provider_reference",null)).select("id").maybeSingle()
    if (reserveError||!reserved) {
      throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran QRIS gagal disiapkan.");
    }

    reservedRef=providerReference;
    stage = "provider_request";
    const intent = await createBinderPayQris({
      tenantId: input.tenantId,
      orderId: input.orderId,
      providerReference,
      amountIdr: input.amountIdr,
      method: "qris",
      idempotencyKey,
    },config);
    const qris: QrisDetails = {
      content: intent.qrContent,
      url: intent.qrUrl,
      expiresAt: intent.expiresAt.toISOString(),
      providerAmountIdr: intent.providerAmountIdr,
      feeAmountIdr: intent.feeAmountIdr,
      contractId: intent.contractId ?? null,
    };

    stage = "payment_persist";
    const { data:persisted,error: updateError } = await admin
      .from("payments")
      .update({
        provider_reference: providerReference,
        status: "awaiting_customer",
        metadata: qrisMetadata(qris,input.source,{personal:access.personal,...(input.counterOnly?{counter_only:true}:{}),platform_partner:sha256Hex(config.partnerId),environment:config.environment}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("tenant_id", input.tenantId).eq("provider_reference",providerReference).eq("status","created").select("id").maybeSingle();
    if (updateError||!persisted) {
      throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran QRIS gagal disimpan.");
    }

    return {
      paymentId: existing.id,
      providerReference,
      amountIdr: input.amountIdr,
      status: "awaiting_customer",
      alreadyPaid: false,
      qris,
    };
  } catch (error) {
    const failure = describeBinderPayFailure(error, stage, correlationId);
    const code = typeof failure.code === "string" ? failure.code : "BINDERPAY_UNEXPECTED";

    if (existing && reservedRef) {
      const { error: metadataError } = await admin
        .from("payments")
        .update({
          status: "failed",
          metadata:{...issuer,qris_error:code,...failure},
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("tenant_id", input.tenantId).eq("status","created").eq("provider_reference",reservedRef);
      if (metadataError) {
        console.error("[qris] gagal menyimpan metadata error QRIS:", metadataError.message);
      }
    }

    if (!(error instanceof BinderPayError)) {
      throw new BinderPayError(
        "BINDERPAY_UNEXPECTED",
        error instanceof Error ? error.message : String(error),
        null,
        null,
        null,
        null,
        error,
        stage,
        correlationId,
      );
    }

    error.stage = stage;
    error.correlationId = correlationId;
    throw error;
  }
}

export async function prepareCashPayment(input: {
  tenantId: string;
  orderId: string;
  amountIdr: number;
  source: "self_order";
}): Promise<PreparedCashPayment> {
  if (!Number.isInteger(input.amountIdr) || input.amountIdr <= 0) {
    throw new BinderPayError("INVALID_AMOUNT", "Nominal pembayaran tunai tidak valid.");
  }

  const admin = createAdminClient();
  await assertNoActiveOtherMethod(admin, input.tenantId, input.orderId, "qris");
  const idempotencyKey = `order:${input.orderId}:cash`;
  const { data: existing } = await admin
    .from("payments")
    .select("id, amount_idr, status")
    .eq("tenant_id", input.tenantId)
    .eq("order_id", input.orderId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existing) {
    return {
      paymentId: existing.id,
      amountIdr: Number(existing.amount_idr),
      status: existing.status,
      alreadyPaid: existing.status === "paid",
    };
  }

  const { data: inserted, error } = await admin
    .from("payments")
    .insert({
      tenant_id: input.tenantId,
      order_id: input.orderId,
      provider: "manual",
      provider_reference: null,
      idempotency_key: idempotencyKey,
      amount_idr: input.amountIdr,
      status: "awaiting_customer",
      payment_method: "cash",
      metadata: { source: input.source, payment_location: "store" },
    })
    .select("id, amount_idr, status")
    .single();
  if (error?.code === "23505") {
    const { data: raced } = await admin
      .from("payments")
      .select("id, amount_idr, status")
      .eq("tenant_id", input.tenantId)
      .eq("order_id", input.orderId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (!raced) {
      throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran tunai gagal dibuat.");
    }
    return {
      paymentId: raced.id,
      amountIdr: Number(raced.amount_idr),
      status: raced.status,
      alreadyPaid: raced.status === "paid",
    };
  }
  if (error || !inserted) {
    throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran tunai gagal dibuat.");
  }
  return {
    paymentId: inserted.id,
    amountIdr: Number(inserted.amount_idr),
    status: inserted.status,
    alreadyPaid: false,
  };
}

export { BinderPayError };
export { describeBinderPayFailure, logBinderPayFailure } from "./failure";
