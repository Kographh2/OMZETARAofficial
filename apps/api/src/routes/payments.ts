import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const qrisSchema = z.object({
  order_id: z.string().uuid(),
  provider: z.enum(["binderpay"]).default("binderpay"),
});

export async function paymentRoutes(app: FastifyInstance) {
  app.get("/v1/payments/:id/status", { preHandler: auth({ tenant: true, permission: "payments:read" }) }, async (request) => {
    const paymentId = String((request.params as { id: string }).id);
    const { data: payment, error } = await app.supabase
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat pembayaran.", 503);
    if (!payment) throw new AppError("NOT_FOUND", "Pembayaran tidak ditemukan.", 404);
    return { payment };
  });

  app.post(
    "/v1/payments/qris",
    { preHandler: auth({ tenant: true, permission: "payments:write", write: true, branch: true }) },
    async (_request, reply) => {
      const configured = Boolean(
        process.env.BINDERPAY_PARTNER_ID &&
          process.env.BINDERPAY_PRIVATE_KEY &&
          process.env.BINDERPAY_PUBLIC_KEY,
      );
      if (!configured) {
        return reply.code(503).send({
          success: false,
          error: {
            code: "PAYMENT_PROVIDER_NOT_CONFIGURED",
            message: "Provider QRIS belum dikonfigurasi. API tidak menganggap pembayaran berhasil.",
          },
          meta: { request_id: _request.id, timestamp: new Date().toISOString() },
        });
      }

      const body = qrisSchema.parse(_request.body);
      const { data: order } = await app.supabase
        .from("orders")
        .select("id,total_idr,status")
        .eq("id", body.order_id)
        .eq("tenant_id", _request.tenantContext!.tenant.id)
        .maybeSingle();
      if (!order) throw new AppError("NOT_FOUND", "Pesanan tidak ditemukan.", 404);
      if (order.status === "completed" || order.status === "cancelled") {
        throw new AppError("CONFLICT", "Status pesanan tidak memungkinkan pembayaran QRIS.", 409);
      }

      return reply.code(501).send({
        success: false,
        error: {
          code: "PAYMENT_ADAPTER_NOT_IMPLEMENTED",
          message: "Adapter QRIS provider belum diimplementasikan di API ini.",
        },
        meta: { request_id: _request.id, timestamp: new Date().toISOString() },
      });
    },
  );
}
