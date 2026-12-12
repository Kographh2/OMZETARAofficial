import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { invokeRpc } from "../lib/rpc";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const adjustSchema = z.object({
  product_id: z.string().uuid(),
  delta: z.coerce.number().min(-1_000_000).max(1_000_000),
  reason: z.enum(["stock_take", "purchase", "wastage", "return", "adjustment"]),
  note: z.string().max(500).optional(),
});

export async function inventoryRoutes(app: FastifyInstance) {
  app.get("/v1/inventory", { preHandler: auth({ tenant: true, permission: "inventory:read" }) }, async (request) => {
    const { data, error } = await app.supabase
      .from("products")
      .select("id,name,sku,price_idr,cost_idr,stock_quantity,track_stock,low_stock_threshold,is_available")
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .order("name");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat stok.", 503);
    return { items: data ?? [] };
  });

  app.get("/v1/inventory/movements", { preHandler: auth({ tenant: true, permission: "inventory:read" }) }, async (request) => {
    const query = request.query as { limit?: string; product_id?: string };
    const limit = Math.min(Number(query.limit ?? 100), 500);
    let builder = app.supabase
      .from("stock_movements")
      .select("*")
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (query.product_id) builder = builder.eq("product_id", query.product_id);
    const { data, error } = await builder;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat pergerakan stok.", 503);
    return { movements: data ?? [] };
  });

  app.post(
    "/v1/inventory/adjustments",
    { preHandler: auth({ tenant: true, permission: "inventory:write", write: true }) },
    async (request, reply) => {
      const body = adjustSchema.parse(request.body);
      const result = await invokeRpc<{ stock_quantity: number; movement_id: string }>(app.supabase, "adjust_stock", {
        p_tenant_id: request.tenantContext!.tenant.id,
        p_product_id: body.product_id,
        p_delta: body.delta,
        p_reason: body.reason,
        p_note: body.note ?? null,
        p_actor_user_id: request.principal?.kind === "user" ? request.principal.userId : null,
      });
      return sendData(reply, request, result, 201);
    },
  );
}
