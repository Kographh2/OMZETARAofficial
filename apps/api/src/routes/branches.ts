import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import type { TenantContext } from "../lib/auth/context";
import { AppError, notFound } from "../lib/errors";
import { sendData } from "../lib/respond";

const createBranchSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(40).optional(),
  address: z.string().max(500).optional(),
  phone: z.string().max(40).optional(),
});

const updateBranchSchema = createBranchSchema.partial();

function branchAccess(app: FastifyInstance, context: TenantContext, branchId: string) {
  return app.supabase
    .from("branches")
    .select("*")
    .eq("id", branchId)
    .eq("tenant_id", String(context.tenant.id))
    .maybeSingle();
}

async function loadBranch(
  app: FastifyInstance,
  context: TenantContext,
  branchId: string,
) {
  const { data: branch, error } = await branchAccess(app, context, branchId);
  if (error) throw new AppError("DATABASE_ERROR", "Gagal membaca cabang.", 503);
  if (!branch) throw notFound("Cabang tidak ditemukan.");
  if (context.role === "cashier" && context.branch?.id !== branchId) {
    throw new AppError("FORBIDDEN", "Kasir hanya dapat mengakses cabang yang ditugaskan.", 403);
  }
  return branch;
}

export async function branchRoutes(app: FastifyInstance) {
  app.get("/v1/branches", { preHandler: auth({ tenant: true, permission: "branches:read" }) }, async (request) => {
    const { data, error } = await app.supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", String(request.tenantContext!.tenant.id))
      .order("name");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat cabang.", 503);
    return { branches: data ?? [] };
  });

  app.post(
    "/v1/branches",
    { preHandler: auth({ tenant: true, permission: "branches:write", write: true }) },
    async (request, reply) => {
      const body = createBranchSchema.parse(request.body);
      const { data, error } = await app.supabase
        .from("branches")
        .insert({
          tenant_id: request.tenantContext!.tenant.id,
          name: body.name,
          code: body.code ?? null,
          address: body.address ?? null,
          phone: body.phone ?? null,
        })
        .select("*")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal membuat cabang.", 503);
      return sendData(reply, request, data, 201);
    },
  );

  app.get("/v1/branches/:id", { preHandler: auth({ tenant: true, permission: "branches:read" }) }, async (request) => {
    const branchId = String((request.params as { id: string }).id);
    return loadBranch(app, request.tenantContext!, branchId);
  });

  app.patch(
    "/v1/branches/:id",
    { preHandler: auth({ tenant: true, permission: "branches:write", write: true }) },
    async (request, reply) => {
      const branchId = String((request.params as { id: string }).id);
      await loadBranch(app, request.tenantContext!, branchId);
      const body = updateBranchSchema.parse(request.body);
      const { data, error } = await app.supabase
        .from("branches")
        .update(body)
        .eq("id", branchId)
        .eq("tenant_id", request.tenantContext!.tenant.id)
        .select("*")
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal mengubah cabang.", 503);
      if (!data) throw notFound("Cabang tidak ditemukan.");
      return sendData(reply, request, data);
    },
  );
}
