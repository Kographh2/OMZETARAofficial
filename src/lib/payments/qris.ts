import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import {
  BinderPayError,
  BINDERPAY_PROVIDER_ID,
  createBinderPayQris,
  createBinderPayReference,
  requireBinderPayConfig,
} from "@/lib/payments/binderpay";

export interface QrisDetails {
  content: string;
  url: string | null;
  expiresAt: string | null;
  providerAmountIdr: number | null;
  feeAmountIdr: number | null;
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
}): Promise<PreparedQrisPayment> {
  requireBinderPayConfig();
  if (!Number.isInteger(input.amountIdr) || input.amountIdr < 100) {
    throw new BinderPayError(
      "INVALID_AMOUNT",
      "Nominal QRIS minimal Rp100.",
    );
  }

  const admin = createAdminClient();
  await assertNoActiveOtherMethod(admin, input.tenantId, input.orderId, "cash");
  const idempotencyKey = `order:${input.orderId}:qris`;
  const { data: existingData } = await admin
    .from("payments")
    .select("id, provider_reference, amount_idr, status, metadata")
    .eq("tenant_id", input.tenantId)
    .eq("order_id", input.orderId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  let existing = existingData as QrisPaymentRow | null;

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
        metadata: { source: input.source },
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

  const providerReference = await createBinderPayReference(input.orderId);
  const { error: reserveError } = await admin
    .from("payments")
    .update({
      provider: BINDERPAY_PROVIDER_ID,
      provider_reference: providerReference,
      status: "created",
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id)
    .eq("tenant_id", input.tenantId);
  if (reserveError) {
    throw new BinderPayError("PAYMENT_WRITE_FAILED", "Pembayaran QRIS gagal disiapkan.");
  }

  try {
    const intent = await createBinderPayQris({
      tenantId: input.tenantId,
      orderId: input.orderId,
      providerReference,
      amountIdr: input.amountIdr,
      method: "qris",
      idempotencyKey,
    });
    const qris: QrisDetails = {
      content: intent.qrContent,
      url: intent.qrUrl,
      expiresAt: intent.expiresAt.toISOString(),
      providerAmountIdr: intent.providerAmountIdr,
      feeAmountIdr: intent.feeAmountIdr,
    };
    const { error: updateError } = await admin
      .from("payments")
      .update({
        provider_reference: providerReference,
        status: "awaiting_customer",
        metadata: qrisMetadata(qris, input.source),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("tenant_id", input.tenantId);
    if (updateError) {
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
    const code = error instanceof BinderPayError ? error.code : "BINDERPAY_ERROR";
    const previousMetadata =
      existing.metadata && typeof existing.metadata === "object"
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const failureDetails =
      error instanceof BinderPayError
        ? {
            provider_error_code: error.providerCode,
            provider_error_message: error.providerMessage
              ? error.providerMessage.slice(0, 500)
              : null,
            provider_http_status: error.status,
            duration_ms: error.durationMs,
          }
        : {};
    const { error: metadataError } = await admin
      .from("payments")
      .update({
        status: "failed",
        metadata: {
          ...previousMetadata,
          source: input.source,
          qris_error: code,
          ...failureDetails,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("tenant_id", input.tenantId);
    if (metadataError) {
      console.error("[qris] gagal menyimpan metadata error QRIS:", metadataError.message);
    }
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

function binderPayFailureDetails(error: unknown): Record<string, unknown> {
  if (!(error instanceof BinderPayError)) {
    return { code: "BINDERPAY_ERROR" };
  }
  return {
    code: error.code,
    provider_code: error.providerCode,
    provider_message: error.providerMessage
      ? error.providerMessage.slice(0, 500)
      : null,
    http_status: error.status,
    duration_ms: error.durationMs,
  };
}

export function logBinderPayFailure(context: string, error: unknown): void {
  console.error(`[${context}] QRIS gagal disiapkan:`, binderPayFailureDetails(error));
}
