import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";
import { openapiDocument } from "../openapi/document";

const applicationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(["pos_web", "pos_desktop", "pos_tablet", "customer_display", "storefront", "internal", "third_party"]),
  allowed_scopes: z.array(z.string().max(80)).max(100).default([]),
});

const credentialSchema = z.object({
  application_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  scopes: z.array(z.string().max(80)).max(100).default([]),
  allowed_tenant_ids: z.array(z.string().uuid()).max(500).default([]),
  expires_at: z.string().datetime().optional(),
});

const rateLimitSchema = z.object({
  limits: z
    .array(
      z.object({
        dimension: z.enum(["ip", "credential", "application", "tenant", "endpoint"]),
        limit: z.coerce.number().int().positive(),
        window_seconds: z.coerce.number().int().positive().max(86_400),
        active: z.boolean().default(true),
      }),
    )
    .min(1)
    .max(200),
});

function adminOnly(permission: string) {
  return auth({ platform: true, permission });
}

export async function adminRoutes(app: FastifyInstance) {
  app.get("/v1/admin/api/overview", { preHandler: auth({ platform: true, permission: "platform.api.view" }) }, async (request) => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: logs, error } = await app.supabase
      .from("api_request_logs")
      .select("status,duration_ms,path,created_at")
      .gte("created_at", since)
      .limit(20_000);
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat log API.", 503);

    const rows = logs ?? [];
    const successful = rows.filter((row) => row.status >= 200 && row.status < 300).length;
    const clientErrors = rows.filter((row) => row.status >= 400 && row.status < 500).length;
    const serverErrors = rows.filter((row) => row.status >= 500).length;
    const durations = rows.map((row) => Number(row.duration_ms ?? 0)).filter((value) => Number.isFinite(value));
    const byEndpoint = new Map<string, number>();
    for (const row of rows) byEndpoint.set(row.path, (byEndpoint.get(row.path) ?? 0) + 1);

    return {
      window: "24h",
      total_requests: rows.length,
      successful,
      failed: serverErrors,
      client_errors: clientErrors,
      server_errors: serverErrors,
      average_response_time_ms: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
      availability_percent: rows.length ? Math.round((successful / rows.length) * 1000) / 10 : 100,
      top_endpoints: [...byEndpoint.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20),
      truncated: (rows.length ?? 0) >= 20_000,
    };
  });

  app.get("/v1/admin/api/logs", { preHandler: auth({ platform: true, permission: "platform.api.logs.view" }) }, async (request) => {
    const query = request.query as {
      limit?: string;
      offset?: string;
      status?: string;
      app_id?: string;
      tenant_id?: string;
      request_id?: string;
    };
    const limit = Math.min(Number(query.limit ?? 100), 500);
    const offset = Math.max(Number(query.offset ?? 0), 0);
    let builder = app.supabase
      .from("api_request_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (query.status) builder = builder.eq("status", query.status);
    if (query.app_id) builder = builder.eq("app_id", query.app_id);
    if (query.tenant_id) builder = builder.eq("tenant_id", query.tenant_id);
    if (query.request_id) builder = builder.eq("request_id", query.request_id);
    const { data, error, count } = await builder;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat log API.", 503);
    return { logs: data ?? [], total: count ?? null, limit, offset };
  });

  app.get("/v1/admin/api/applications", { preHandler: adminOnly("platform.api.manage") }, async () => {
    const { data, error } = await app.supabase.from("api_applications").select("*").order("created_at");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat aplikasi.", 503);
    return { applications: data ?? [] };
  });

  app.post("/v1/admin/api/applications", { preHandler: adminOnly("platform.api.manage") }, async (request, reply) => {
    const body = applicationSchema.parse(request.body);
    const { data, error } = await app.supabase
      .from("api_applications")
      .insert({ ...body, status: "active" })
      .select("*")
      .single();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal mendaftarkan aplikasi.", 503);
    return sendData(reply, request, data, 201);
  });

  app.get("/v1/admin/api/credentials", { preHandler: adminOnly("platform.api.credentials.manage") }, async () => {
    const { data, error } = await app.supabase
      .from("api_credentials")
      .select("id,application_id,name,scopes,allowed_tenant_ids,expires_at,last_used_at,created_at,revoked_at,rotated_at")
      .order("created_at");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat credential.", 503);
    return { credentials: data ?? [] };
  });

  app.post("/v1/admin/api/credentials", { preHandler: adminOnly("platform.api.credentials.manage") }, async (request, reply) => {
    const body = credentialSchema.parse(request.body);
    const { data: application } = await app.supabase
      .from("api_applications")
      .select("id,status")
      .eq("id", body.application_id)
      .maybeSingle();
    if (!application) throw new AppError("NOT_FOUND", "Aplikasi tidak ditemukan.", 404);
    if (application.status !== "active") throw new AppError("CONFLICT", "Aplikasi tidak aktif.", 409);

    const { generateApiKey, hashSecret, apiKeyPrefix } = await import("../lib/auth/credentials");
    const apiKey = generateApiKey();
    const { data, error } = await app.supabase
      .from("api_credentials")
      .insert({
        application_id: body.application_id,
        name: body.name,
        key_hash: hashSecret(apiKey),
        key_prefix: apiKeyPrefix(apiKey),
        scopes: body.scopes,
        allowed_tenant_ids: body.allowed_tenant_ids,
        expires_at: body.expires_at ?? null,
        created_by: (() => {
          const principal = request.principal;
          return principal?.kind === "user" ? principal.userId : null;
        })(),
      })
      .select("id,application_id,name,scopes,allowed_tenant_ids,expires_at,created_at,revoked_at")
      .single();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal membuat credential.", 503);
    return sendData(reply, request, { credential: data, api_key: apiKey }, 201);
  });

  app.post("/v1/admin/api/credentials/:id/rotate", { preHandler: adminOnly("platform.api.credentials.manage") }, async (request, reply) => {
    const credentialId = String((request.params as { id: string }).id);
    const { generateApiKey, hashSecret, apiKeyPrefix } = await import("../lib/auth/credentials");
    const apiKey = generateApiKey();
    const { data, error } = await app.supabase
      .from("api_credentials")
      .update({
        key_hash: hashSecret(apiKey),
        key_prefix: apiKeyPrefix(apiKey),
        rotated_at: new Date().toISOString(),
      })
      .eq("id", credentialId)
      .is("revoked_at", null)
      .select("id,application_id,name,scopes,allowed_tenant_ids,expires_at,created_at,revoked_at")
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal merotasi credential.", 503);
    if (!data) throw new AppError("NOT_FOUND", "Credential tidak ditemukan atau sudah dicabut.", 404);
    return sendData(reply, request, { credential: data, api_key: apiKey }, 201);
  });

  app.post("/v1/admin/api/credentials/:id/revoke", { preHandler: adminOnly("platform.api.credentials.manage") }, async (request, reply) => {
    const credentialId = String((request.params as { id: string }).id);
    const { data, error } = await app.supabase
      .from("api_credentials")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", credentialId)
      .is("revoked_at", null)
      .select("id,revoked_at")
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal mencabut credential.", 503);
    if (!data) throw new AppError("NOT_FOUND", "Credential tidak ditemukan atau sudah dicabut.", 404);
    return sendData(reply, request, data);
  });

  app.get("/v1/admin/api/credentials/:id/usage", { preHandler: adminOnly("platform.api.logs.view") }, async (request) => {
    const credentialId = String((request.params as { id: string }).id);
    const { data, error } = await app.supabase
      .from("api_request_logs")
      .select("*")
      .eq("credential_id", credentialId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat riwayat pemakaian.", 503);
    return { usage: data ?? [] };
  });

  app.get("/v1/admin/api/rate-limits", { preHandler: adminOnly("platform.api.rate_limits.manage") }, async () => {
    const { data, error } = await app.supabase.from("api_rate_limits").select("*").order("dimension");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat rate limit.", 503);
    return { limits: data ?? [] };
  });

  app.put("/v1/admin/api/rate-limits", { preHandler: adminOnly("platform.api.rate_limits.manage") }, async (request, reply) => {
    const body = rateLimitSchema.parse(request.body);
    const { error: deleteError } = await app.supabase.from("api_rate_limits").delete().eq("active", true);
    if (deleteError) throw new AppError("DATABASE_ERROR", "Gagal mengganti rate limit.", 503);
    const { data, error } = await app.supabase
      .from("api_rate_limits")
      .insert(
        body.limits.map((limit) => ({ ...limit, updated_at: new Date().toISOString() })),
      )
      .select("*");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal menyimpan rate limit.", 503);
    return sendData(reply, request, { limits: data ?? [] });
  });

  app.get("/v1/admin/api/docs", { preHandler: adminOnly("platform.api.view") }, async (_request, reply) => {
    return reply.send(openapiDocument);
  });

  app.get("/v1/admin/api/integrations", { preHandler: adminOnly("platform.api.integrations.manage") }, async () => {
    const binderpayConfigured = Boolean(
      process.env.BINDERPAY_PARTNER_ID &&
        process.env.BINDERPAY_PRIVATE_KEY &&
        process.env.BINDERPAY_PUBLIC_KEY,
    );
    return {
      payments: {
        binderpay: {
          configured: binderpayConfigured,
          mode: process.env.BINDERPAY_ENV === "production" ? "production" : "sandbox",
          qris_adapter: "not_implemented",
        },
      },
      webhooks: {
        signature_configured: Boolean(process.env.WEBHOOK_SIGNATURE_SECRET),
        inbound: "verified_and_idempotent",
        outbound_delivery: "not_implemented",
      },
      devices: {
        registration: "implemented",
        customer_display_pairing: "implemented",
      },
      note: "Tanpa rahasia provider. Aktivasi provider hanya setelah kredensial dan persetujuan resmi.",
    };
  });
}
