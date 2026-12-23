import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const updateSettingsSchema = z
  .object({
    receipt_footer: z.string().max(255).optional(),
    tax_enabled: z.boolean().optional(),
    tax_name: z.string().trim().min(1).max(80).optional(),
    tax_percent: z.coerce.number().min(0).max(100).optional(),
    service_charge_enabled: z.boolean().optional(),
    service_charge_mode: z.enum(["percent", "amount"]).optional(),
    service_charge_value: z.coerce.number().min(0).max(1_000_000_000).optional(),
    accept_orders: z.boolean().optional(),
    min_order_idr: z.coerce.number().int().min(0).optional(),
    allow_dine_in: z.boolean().optional(),
    allow_takeaway: z.boolean().optional(),
    allow_pickup: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Minimal satu field konfigurasi wajib diisi.",
  });

function tenantId(request: FastifyRequest): string {
  const context = request.tenantContext;
  if (!context) throw new AppError("UNAUTHORIZED", "Konteks tenant belum tersedia.", 401);
  return String(context.tenant.id);
}

export async function tenantRoutes(app: FastifyInstance) {
  app.get("/v1/tenants/me", { preHandler: auth({ tenant: true, permission: "tenants:read" }) }, async (request) => {
    const context = request.tenantContext!;
    const { data: settings } = await app.supabase
      .from("tenant_settings")
      .select("*")
      .eq("tenant_id", tenantId(request))
      .maybeSingle();

    return {
          tenant: context.tenant,
          settings: settings ?? null,
          branch: context.branch ?? null,
          role: context.role,
          permissions: context.permissions,
        };
  });

  app.get("/v1/tenants/me/settings", { preHandler: auth({ tenant: true, permission: "settings:read" }) }, async (request) => {
    const { data: settings, error } = await app.supabase
      .from("tenant_settings")
      .select("*")
      .eq("tenant_id", tenantId(request))
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal membaca konfigurasi toko.", 503);
    return settings ?? {};
  });

  app.patch(
    "/v1/tenants/me/settings",
    { preHandler: auth({ tenant: true, permission: "settings:write", write: true }) },
    async (request, reply) => {
      const body = updateSettingsSchema.parse(request.body);
      const { data: settings, error } = await app.supabase
        .from("tenant_settings")
        .update(body)
        .eq("tenant_id", tenantId(request))
        .select("*")
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal menyimpan konfigurasi toko.", 503);
      if (!settings) throw new AppError("NOT_FOUND", "Konfigurasi toko tidak ditemukan.", 404);
      return sendData(reply, request, settings);
    },
  );
}
