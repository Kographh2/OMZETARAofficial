import type { FastifyReply, FastifyRequest, FastifyInstance } from "fastify";
import { z } from "zod";
import { invokeRpc } from "../lib/rpc";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";
import { verifyWebhookSignature } from "../lib/webhook";

const bodySchema = z.record(z.string(), z.unknown()).optional();

const SENSITIVE_KEYS = new Set([
  "password",
  "secret",
  "token",
  "access_token",
  "refresh_token",
  "card_number",
  "cvv",
  "cvc",
  "private_key",
  "signature",
]);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      output[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[redacted]" : redact(entry);
    }
    return output;
  }
  return value;
}

export async function webhookRoutes(app: FastifyInstance) {
  app.post("/v1/webhooks/payments/:provider", async (request, reply) => {
    const provider = String((request.params as { provider: string }).provider).toLowerCase();
    if(provider==="binderpay"){
      return sendError(reply, request, "WRONG_WEBHOOK", "Gunakan endpoint notifikasi resmi BinderPay.", 404);
    }
    const secret = request.server.env.WEBHOOK_SIGNATURE_SECRET;
    if (!secret) {
      return sendError(
        reply,
        request,
        "SERVICE_UNAVAILABLE",
        "WEBHOOK_SIGNATURE_SECRET belum dikonfigurasi.",
        503,
      );
    }

    const signature = request.headers["x-signature"] ?? request.headers["x-provider-signature"];
    const timestamp = request.headers["x-timestamp"] ?? request.headers["x-webhook-timestamp"];
    const rawBody = (request as FastifyRequest & { rawBody?: string }).rawBody ?? "";
    if (typeof signature !== "string" || typeof timestamp !== "string") {
      return sendError(reply, request, "UNAUTHORIZED", "Header signature/timestamp diperlukan.", 401);
    }
    if (!verifyWebhookSignature(
      rawBody,
      timestamp,
      signature,
      secret,
      request.server.env.WEBHOOK_TOLERANCE_SECONDS,
    )) {
      return sendError(reply, request, "INVALID_SIGNATURE", "Tanda tangan webhook tidak valid.", 401);
    }

    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, request, "VALIDATION_ERROR", "Payload webhook tidak valid.", 422);
    }
    const body = (parsed.data ?? {}) as Record<string, any>;

    const eventIdHeader = request.headers["x-provider-event-id"];
    const eventId = typeof eventIdHeader === "string"
      ? eventIdHeader
      : String(body.id ?? body.event_id ?? body.event?.id ?? "");
    if (!eventId) {
      return sendError(reply, request, "VALIDATION_ERROR", "ID event provider wajib ada.", 422);
    }

    const providerReference = body.provider_reference
      ?? body.transaction_id
      ?? body.payment_id
      ?? body.order_id
      ?? null;

    const { data: event, error: insertError } = await app.supabase
      .from("payment_webhook_events")
      .insert({
        provider,
        provider_event_id: eventId,
        provider_reference: providerReference ? String(providerReference) : null,
        redacted_payload: redact(body),
      })
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return sendData(reply, request, { duplicate: true, provider_event_id: eventId });
      }
      throw new AppError("DATABASE_ERROR", "Gagal menyimpan event webhook.", 503);
    }
    const eventIdValue = (event as { id: string } | null)?.id;
    if (!eventIdValue) {
      throw new AppError("DATABASE_ERROR", "Event webhook tidak memiliki ID.", 503);
    }

    const status = String(body.status ?? body.event?.status ?? "");
    const normalized = status.toLowerCase();
    if (!providerReference || !["paid", "completed", "settled", "success"].includes(normalized)) {
      await app.supabase
        .from("payment_webhook_events")
        .update({ processing_status: "received", processed_at: new Date().toISOString() })
        .eq("id", eventIdValue);
      return sendData(reply, request, { processed: false, matched: false });
    }

    const { data: paymentData } = await app.supabase
      .from("payments")
      .select("id,tenant_id,order_id,payment_method")
      .eq("provider", provider)
      .eq("provider_reference", String(providerReference))
      .maybeSingle();
    const payment = paymentData as
      | { id: string; tenant_id: string; order_id: string; payment_method: string | null }
      | null;

    if (!payment) {
      await app.supabase
        .from("payment_webhook_events")
        .update({ processing_status: "received", processed_at: new Date().toISOString() })
        .eq("id", eventIdValue);
      return sendData(reply, request, { processed: false, matched: false });
    }

    try {
      const settlementId = await invokeRpc<string>(app.supabase, "settle_order_payment", {
        p_tenant_id: payment.tenant_id,
        p_order_id: payment.order_id,
        p_payment_id: payment.id,
        p_provider: provider,
        p_provider_reference: String(providerReference),
        p_payment_method: payment.payment_method ?? "qris",
        p_idempotency_key: `webhook:${eventId}`,
        p_actor_user_id: null,
        p_metadata: { event_id: eventId },
      });
      await app.supabase
        .from("payment_webhook_events")
        .update({ processing_status: "processed", processed_at: new Date().toISOString() })
        .eq("id", eventIdValue);
      return sendData(reply, request, { processed: true, settlement_id: settlementId });
    } catch (error) {
      await app.supabase
        .from("payment_webhook_events")
        .update({ processing_status: "failed", processed_at: new Date().toISOString() })
        .eq("id", eventIdValue);
      throw error;
    }
  });
}

function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  code: string,
  message: string,
  status: number,
) {
  return reply.status(status).send({
    success: false,
    error: { code, message },
    meta: { request_id: request.id, timestamp: new Date().toISOString() },
  });
}
