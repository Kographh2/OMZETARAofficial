import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { ALL_PLATFORM_PERMISSIONS, permissionsFor } from "../lib/auth/context";
import { AppError, notFound } from "../lib/errors";
import { sendData, sendNoContent } from "../lib/respond";

const deviceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  platform: z.enum(["ios", "android", "web", "desktop", "other"]).default("web"),
  app_version: z.string().max(40).optional(),
});

async function listAccess(app: FastifyInstance, principal: import("../lib/auth/context").Principal) {
  if (principal.kind === "credential") {
    const { data: tenants } = await app.supabase
      .from("tenants")
      .select("id,name,slug,status")
      .in("id", principal.allowedTenantIds);
    return (tenants ?? []).map((tenant) => ({
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      role: "credential",
      permissions: principal.scopes,
    }));
  }

  const { data: memberships, error } = await app.supabase
    .from("tenant_memberships")
    .select("tenant_id,role")
    .eq("user_id", principal.userId)
    .eq("is_active", true);
  if (error) throw new AppError("DATABASE_UNAVAILABLE", "Gagal membaca akses tenant.", 503);

  const ids = (memberships ?? []).map((row) => row.tenant_id);
  const { data: tenants } = ids.length
    ? await app.supabase.from("tenants").select("id,name,slug,status").in("id", ids)
    : { data: [] };

  return (memberships ?? []).map((membership) => {
    const tenant = (tenants ?? []).find((row) => row.id === membership.tenant_id);
    return {
      id: membership.tenant_id,
      name: tenant?.name ?? null,
      slug: tenant?.slug ?? null,
      status: tenant?.status ?? null,
      role: membership.role,
      permissions: permissionsFor(principal, membership),
    };
  });
}

export async function authRoutes(app: FastifyInstance) {
  app.get("/v1/auth/session", { preHandler: auth() }, async (request) => {
    const principal = request.principal!;
    return {
      principal: principal.kind === "user"
        ? {
            kind: "user",
            user_id: principal.userId,
            email: principal.email ?? null,
            is_platform_admin: principal.isPlatformAdmin,
          }
        : {
            kind: "credential",
            credential_id: principal.credentialId,
            app_id: principal.appId,
            scopes: principal.scopes,
          },
      access: await listAccess(app, principal),
    };
  });

  app.get("/v1/auth/permissions", { preHandler: auth() }, async (request) => {
    const principal = request.principal!;
    if (principal.kind === "credential") return { permissions: principal.scopes };

    const { data: memberships, error } = await app.supabase
      .from("tenant_memberships")
      .select("tenant_id,role,is_active")
      .eq("user_id", principal.userId)
      .eq("is_active", true);
    if (error) throw new AppError("DATABASE_UNAVAILABLE", "Gagal membaca permission tenant.", 503);

    const permissions = new Set<string>();
    if (principal.isPlatformAdmin) {
      for (const permission of ALL_PLATFORM_PERMISSIONS) permissions.add(permission);
    }
    for (const membership of memberships ?? []) {
      for (const permission of permissionsFor(principal, membership)) permissions.add(permission);
    }
    return { permissions: [...permissions] };
  });

  app.post(
    "/v1/auth/devices",
    { preHandler: auth() },
    async (request, reply) => {
      if (request.principal!.kind !== "user") {
        throw new AppError("FORBIDDEN", "API key tidak dapat mendaftar device pengguna.", 403);
      }
      const body = deviceSchema.parse(request.body);
      const token = `dev_${randomBytes(32).toString("base64url")}`;
      const { data, error } = await app.supabase
        .from("auth_devices")
        .insert({
          user_id: request.principal!.userId,
          name: body.name,
          platform: body.platform,
          app_version: body.app_version ?? null,
          device_token_hash: createHash("sha256").update(token).digest("hex"),
        })
        .select("id,name,platform,created_at")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal menyimpan device.", 503);
      return sendData(reply, request, { device: data, device_token: token }, 201);
    },
  );

  app.get("/v1/auth/devices", { preHandler: auth() }, async (request) => {
    if (request.principal!.kind !== "user") {
      throw new AppError("FORBIDDEN", "API key tidak dapat mengakses device pengguna.", 403);
    }
    const { data, error } = await app.supabase
      .from("auth_devices")
      .select("id,name,platform,app_version,last_seen_at,revoked_at,created_at")
      .eq("user_id", request.principal!.userId)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat device.", 503);
    return { devices: data ?? [] };
  });

  app.post(
    "/v1/auth/devices/:id/revoke",
    { preHandler: auth() },
    async (request, reply) => {
      if (request.principal!.kind !== "user") {
        throw new AppError("FORBIDDEN", "API key tidak dapat mencabut device pengguna.", 403);
      }
      const { data, error } = await app.supabase
        .from("auth_devices")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", String((request.params as { id: string }).id))
        .eq("user_id", request.principal!.userId)
        .is("revoked_at", null)
        .select("id,revoked_at")
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal mencabut device.", 503);
      if (!data) throw notFound("Device tidak ditemukan.");
      return sendData(reply, request, data);
    },
  );

  app.post("/v1/auth/logout", { preHandler: auth() }, async (_request, reply) => {
    return sendNoContent(reply, _request);
  });
}
