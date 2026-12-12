import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth, requireUserPrincipal } from "../lib/auth/middleware";
import { invokeRpc } from "../lib/rpc";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const refundSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export async function transactionRoutes(app: FastifyInstance) {
  app.get("/v1/transactions", { preHandler: auth({ tenant: true, permission: "transactions:read" }) }, async (request) => {
    const query = request.query as { order_id?: string; status?: string; limit?: string };
    const context = request.tenantContext!;
    const limit = Math.min(Number(query.limit ?? 50), 200);
    let builder = app.supabase
      .from("payments")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (context.role === "cashier") {
      if (!context.branch) throw new AppError("FORBIDDEN", "Cabang kasir belum ditetapkan.", 403);
      const { data: orders, error: ordersError } = await app.supabase
        .from("orders")
        .select("id")
        .eq("tenant_id", context.tenant.id)
        .eq("branch_id", context.branch.id);
      if (ordersError) throw new AppError("DATABASE_ERROR", "Gagal memuat pesanan.", 503);
      const orderIds = (orders ?? []).map((order) => order.id);
      if (orderIds.length === 0) return { transactions: [] };
      builder = builder.in("order_id", orderIds);
    }
    if (query.order_id) builder = builder.eq("order_id", query.order_id);
    if (query.status) builder = builder.eq("status", query.status);
    const { data, error } = await builder;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat transaksi.", 503);
    return { transactions: data ?? [] };
  });

  app.get("/v1/transactions/:id", { preHandler: auth({ tenant: true, permission: "transactions:read" }) }, async (request) => {
    const transactionId = String((request.params as { id: string }).id);
    const { data: transaction, error } = await app.supabase
      .from("payments")
      .select("*")
      .eq("id", transactionId)
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat transaksi.", 503);
    if (!transaction) throw new AppError("NOT_FOUND", "Transaksi tidak ditemukan.", 404);
    return { transaction };
  });

  app.post(
    "/v1/transactions/:id/refund",
    { preHandler: auth({ tenant: true, permission: "transactions:refund", write: true }) },
    async (request, reply) => {
      const body = refundSchema.parse(request.body);
      const context = request.tenantContext!;
      const actor = requireUserPrincipal(request);

      const { data: transaction, error } = await app.supabase
        .from("payments")
        .select("*")
        .eq("id", String((request.params as { id: string }).id))
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat transaksi.", 503);
      if (!transaction) throw new AppError("NOT_FOUND", "Transaksi tidak ditemukan.", 404);
      if (transaction.status !== "paid") {
        throw new AppError("CONFLICT", "Transaksi tidak dalam status paid.", 409);
      }

      const paymentId = await invokeRpc<string>(app.supabase, "refund_order", {
        p_tenant_id: context.tenant.id,
        p_order_id: transaction.order_id,
        p_actor_user_id: actor.userId,
        p_reason: body.reason,
      });

      const { data: refunded } = await app.supabase
        .from("payments")
        .select("*")
        .eq("id", paymentId)
        .maybeSingle();
      return sendData(reply, request, { transaction: refunded ?? null, refunded: true });
    },
  );
}
