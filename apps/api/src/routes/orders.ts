import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { invokeRpc } from "../lib/rpc";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const orderItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().positive().max(100),
  optionValueIds: z.array(z.string().uuid()).max(20).optional(),
  notes: z.string().max(500).optional(),
});

const discountSchema = z.object({
  type: z.enum(["percent", "amount"]),
  value: z.coerce.number().min(0),
});

const payCashSchema = z.object({
  idempotency_key: z.string().trim().min(8).max(200),
  cash_received_idr: z.coerce.number().int().min(0).optional(),
});

const createOrderSchema = z.object({
  source: z.enum(["pos", "self_order"]),
  order_type: z.enum(["dine_in", "takeaway", "pickup"]),
  customer_name: z.string().trim().max(120).optional(),
  customer_contact: z.string().trim().max(120).optional(),
  notes: z.string().max(1000).optional(),
  items: z.array(orderItemSchema).min(1).max(50),
  discount: discountSchema.optional(),
  payment_method: z.enum(["cash", "transfer", "qris_sandbox", "unpaid"]),
  payment_provider: z.string().max(80).optional(),
  payment_reference: z.string().trim().max(200).optional(),
  idempotency_key: z.string().trim().min(8).max(200),
});

async function loadOrder(app: FastifyInstance, tenantId: string, orderId: string) {
  const { data: order, error } = await app.supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat pesanan.", 503);
  if (!order) throw new AppError("NOT_FOUND", "Pesanan tidak ditemukan.", 404);

  const [{ data: items, error: itemError }, { data: payments, error: paymentError }] = await Promise.all([
    app.supabase.from("order_items").select("*").eq("tenant_id", tenantId).eq("order_id", orderId).order("id"),
    app.supabase.from("payments").select("*").eq("tenant_id", tenantId).eq("order_id", orderId).order("created_at"),
  ]);

  if (itemError || paymentError) throw new AppError("DATABASE_ERROR", "Detail transaksi gagal dimuat. Periksa riwayat.", 503);
  return { order, items: items ?? [], payments: payments ?? [] };
}

export async function orderRoutes(app: FastifyInstance) {
  app.post(
    "/v1/orders",
    { preHandler: auth({ tenant: true, permission: "orders:write", write: true, branch: true }) },
    async (request, reply) => {
      const body = createOrderSchema.parse(request.body);
      const principal = request.principal!;
      const context = request.tenantContext!;

      if (principal.kind === "credential" && body.source !== "self_order") {
        throw new AppError("FORBIDDEN", "Credential hanya dapat membuat order self-order.", 403);
      }
      if (body.source === "pos" && !context.branch) {
        throw new AppError("VALIDATION_ERROR", "Cabang wajib untuk order POS.", 422);
      }

      const result = await invokeRpc<{
        order_id: string;
        order_number: string;
        public_token: string;
        total_idr: number;
        paid: boolean;
        replayed: boolean;
      }>(app.supabase, "create_order", {
        p_tenant_id: context.tenant.id,
        p_branch_id: context.branch?.id ?? null,
        p_source: body.source,
        p_order_type: body.order_type,
        p_customer_name: body.customer_name ?? null,
        p_customer_contact: body.customer_contact ?? null,
        p_notes: body.notes ?? null,
        p_items: body.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          optionValueIds: item.optionValueIds ?? [],
          notes: item.notes ?? null,
        })),
        p_discount: body.discount ?? null,
        p_actor_user_id: principal.kind === "user" ? principal.userId : null,
        p_actor_role: context.role,
        p_idempotency_key: body.idempotency_key,
        p_payment_method: body.payment_method,
        p_payment_provider: body.payment_provider ?? null,
        p_payment_reference: body.payment_reference ?? null,
      });

      const loaded = await loadOrder(app, String(context.tenant.id), result.order_id);
      return sendData(
        reply,
        request,
        { ...loaded, replayed: result.replayed },
        result.replayed ? 200 : 201,
      );
    },
  );

  app.post(
    "/v1/orders/:id/pay-cash",
    { preHandler: auth({ tenant: true, permission: "orders:write", write: true, branch: true }) },
    async (request, reply) => {
      const body = payCashSchema.parse(request.body);
      const context = request.tenantContext!;
      const orderId = String((request.params as { id: string }).id);
      const principal = request.principal!;

      if (principal.kind !== "user") {
        throw new AppError("FORBIDDEN", "API key tidak dapat mencatat pembayaran tunai.", 403);
      }

      const existing = await loadOrder(app, String(context.tenant.id), orderId);
      if (context.role === "cashier" && context.branch?.id !== existing.order.branch_id) {
        throw new AppError("FORBIDDEN", "Kasir hanya dapat membayar pesanan di cabangnya.", 403);
      }
      if (existing.order.status === "cancelled") {
        throw new AppError("CONFLICT", "Pesanan dibatalkan; tidak dapat dibayar.", 409);
      }
      if(existing.order.source==="self_order"){
        const {data,error}=await app.supabase.from("counter_orders").select("order_id").eq("tenant_id",context.tenant.id).eq("order_id",orderId).maybeSingle();
        if(error||data)throw new AppError("CONFLICT","Cocokkan pesanan QRIS di kasir.",409);
      }
      if (existing.order.paid_at) {
        return sendData(reply, request, { ...existing, replayed: true });
      }

      if (existing.payments.some(p => p.payment_method === "qris" &&
        !["cancelled","expired","failed"].includes(p.status))) {
        throw new AppError("QRIS_ACTIVE", "QRIS masih aktif. Periksa pembayaran sebelum menerima uang tunai.", 409);
      }
      if (!Number.isSafeInteger(body.cash_received_idr) || body.cash_received_idr! < Number(existing.order.total_idr)) {
        throw new AppError("VALIDATION_ERROR", "Uang diterima kurang dari total pesanan.", 422);
      }
      const paymentId = await invokeRpc<string>(app.supabase, "settle_order_payment", {
        p_tenant_id: context.tenant.id,
        p_order_id: orderId,
        p_payment_id: null,
        p_provider: "cash",
        p_provider_reference: `cash-${orderId}`,
        p_payment_method: "cash",
        p_idempotency_key: body.idempotency_key,
        p_actor_user_id: principal.userId,
        p_metadata:
          body.cash_received_idr != null
            ? { cash_received_idr: body.cash_received_idr }
            : null,
      });

      const loaded = await loadOrder(app, String(context.tenant.id), orderId);
      return sendData(reply, request, { ...loaded, payment_id: paymentId, replayed: false });
    },
  );

  app.get("/v1/orders", { preHandler: auth({ tenant: true, permission: "orders:read" }) }, async (request) => {
    const query = request.query as { status?: string; branch_id?: string; limit?: string };
    const context = request.tenantContext!;
    const limit = Math.min(Number(query.limit ?? 50), 200);
    let builder = app.supabase
      .from("orders")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (context.role === "cashier") {
      if (query.branch_id && query.branch_id !== context.branch?.id) {
        throw new AppError("FORBIDDEN", "Kasir hanya dapat mengakses cabang yang ditugaskan.", 403);
      }
      builder = builder.eq("branch_id", context.branch?.id ?? "");
    } else if (query.branch_id) {
      builder = builder.eq("branch_id", query.branch_id);
    }
    if (query.status) builder = builder.eq("status", query.status);
    const { data, error } = await builder;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat pesanan.", 503);
    return { orders: data ?? [] };
  });

  app.get("/v1/orders/:id", { preHandler: auth({ tenant: true, permission: "orders:read" }) }, async (request) => {
    const orderId = String((request.params as { id: string }).id);
    const context = request.tenantContext!;
    const order = await loadOrder(app, String(context.tenant.id), orderId);
    if (context.role === "cashier" && context.branch?.id !== order.order.branch_id) {
      throw new AppError("FORBIDDEN", "Kasir hanya dapat mengakses pesanan di cabangnya.", 403);
    }
    return order;
  });

  app.post(
    "/v1/orders/:id/cancel",
    { preHandler: auth({ tenant: true, permission: "orders:cancel", write: true }) },
    async (request, reply) => {
      const orderId = String((request.params as { id: string }).id);
      const context = request.tenantContext!;
      const { data: order, error } = await app.supabase
        .from("orders")
        .select("id,status,paid_at")
        .eq("id", orderId)
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat pesanan.", 503);
      if (!order) throw new AppError("NOT_FOUND", "Pesanan tidak ditemukan.", 404);
      if (order.paid_at) {
        throw new AppError("CONFLICT", "Pesanan sudah terbayar; gunakan refund untuk pembayaran.", 409);
      }
      if (order.status === "cancelled") {
        return sendData(reply, request, { order_id: orderId, already_cancelled: true });
      }

      const { data: updated, error: updateError } = await app.supabase
        .from("orders")
        .update({ status: "cancelled", cancelled_reason: "Dibatalkan melalui API" })
        .eq("id", orderId)
        .eq("tenant_id", context.tenant.id)
        .select("*")
        .maybeSingle();
      if (updateError) throw new AppError("DATABASE_ERROR", "Gagal membatalkan pesanan.", 503);
      if (!updated) throw new AppError("NOT_FOUND", "Pesanan tidak ditemukan.", 404);

      await app.supabase.from("order_status_events").insert({
        tenant_id: context.tenant.id,
        order_id: orderId,
        from_status: order.status,
        to_status: "cancelled",
        actor_user_id: principalUserId(request),
        note: "Dibatalkan melalui API",
      });

      return sendData(reply, request, updated);
    },
  );
}

function principalUserId(request: FastifyRequest): string | null {
  const principal = request.principal;
  return principal?.kind === "user" ? principal.userId : null;
}
