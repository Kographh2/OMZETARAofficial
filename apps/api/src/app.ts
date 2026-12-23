import crypto from "node:crypto";
import { ZodError } from "zod";
import { createAuthClient } from "./lib/supabase/auth-client";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnv } from "./config/env";
import { AppError, isAppError } from "./lib/errors";
import { sendError } from "./lib/respond";
import type { Supabase } from "./lib/supabase/admin";
import { registerRoutes } from "./routes/index";

export interface BuildOptions {
  env: ApiEnv;
  supabase: Supabase;
  authClient?: SupabaseClient | null;
}

function rateKey(request: FastifyRequest): string {
  const apiKey = request.headers["x-api-key"];
  const tenant = request.headers["x-tenant-id"];
  const parts = [request.ip];
  if (typeof apiKey === "string" && apiKey.length > 0) {
    parts.push(crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 16));
  }
  if (typeof tenant === "string" && tenant.length > 0) parts.push(tenant);
  return parts.join(":");
}

export async function buildApp(options: BuildOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: options.env.API_LOG_LEVEL,
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers[\"x-api-key\"]",
          "req.headers.cookie",
          "req.headers[\"x-device-token\"]",
          "req.headers[\"x-api-secret\"]",
        ],
        censor: "[redacted]",
      },
    },
    requestIdHeader: "x-request-id",
    bodyLimit: options.env.API_BODY_LIMIT,
    trustProxy: true,
  });

  app.decorate("supabase", options.supabase);
  app.decorate("authClient", options.authClient ?? (
    options.env.SUPABASE_URL && options.env.SUPABASE_ANON_KEY ? createAuthClient(options.env) : null
  ));
  app.decorate("env", options.env);

  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (request, body, done) => {
    const raw = body.toString();
    (request as FastifyRequest & { rawBody?: string }).rawBody = raw;
    try {
      done(null, JSON.parse(raw) as unknown);
    } catch (error) {
      done(error as Error, false);
    }
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: ["http://tauri.localhost", "https://tauri.localhost", ...options.env.API_CORS_ORIGINS.split(",")]
      .map((value: string) => value.trim())
      .filter(Boolean),
    credentials: false,
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "X-Api-Key",
      "X-Tenant-Id",
      "X-Branch-Id",
      "X-Device-Token",
      "Idempotency-Key",
      "X-Request-Id",
      "X-Signature",
      "X-Timestamp",
    ],
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    maxAge: 600,
  });
  await app.register(rateLimit, {
    global: true,
    max: options.env.API_RATE_LIMIT_MAX,
    timeWindow: options.env.API_RATE_LIMIT_WINDOW_MS,
    keyGenerator: rateKey,
    allowList: (request) => request.url.startsWith("/health"),
  });

  app.addHook("onError", async (request, _reply, error) => {
    request.errorCode = isAppError(error) ? error.code : "INTERNAL_ERROR";
  });

  app.addHook("onResponse", async (request, reply) => {
    if (request.url.startsWith("/health") || request.url.startsWith("/v1/openapi.json")) return;
    const tenantId = request.tenantContext?.tenant.id;
    const userId = request.principal?.kind === "user" ? request.principal.userId : undefined;
    const credentialId = request.principal?.kind === "credential" ? request.principal.credentialId : undefined;
    const appId = request.principal?.kind === "credential" ? request.principal.appId : undefined;

    void Promise.resolve(
      request.server.supabase.from("api_request_logs").insert({
        request_id: request.id,
        method: request.method,
        path: request.url.split("?")[0],
        status: reply.statusCode,
        duration_ms: (reply as unknown as { getResponseTime?: () => number }).getResponseTime?.() ?? 0,
        app_id: appId,
        credential_id: credentialId,
        tenant_id: tenantId,
        user_id: userId,
        error_code: request.errorCode ?? null,
        client_ref: request.headers["x-client-ref"]?.toString() ?? null,
      }),
    )
      .then(() => undefined)
      .catch(() => undefined);
  });

  app.addHook("onSend", async (request, reply, payload) => {
    if (
      request.url.startsWith("/health") ||
      request.url.startsWith("/v1/admin/api/docs")
    ) {
      return payload;
    }

    if (typeof payload === "string" || Buffer.isBuffer(payload)) {
      if (typeof payload === "string") {
        try {
          const parsed = JSON.parse(payload) as { success?: unknown } | null;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.success === undefined) {
            return JSON.stringify({
              success: true,
              data: parsed,
              meta: { request_id: request.id, timestamp: new Date().toISOString() },
            });
          }
        } catch {
          // Not JSON; leave untouched.
        }
      }
      return payload;
    }

    const body = payload as { success?: boolean; data?: unknown } | null;
    if (body && typeof body === "object" && !Array.isArray(body) && body.success === undefined) {
      return JSON.stringify({
        success: true,
        data: body,
        meta: { request_id: request.id, timestamp: new Date().toISOString() },
      });
    }
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    if ((error as { statusCode?: number }).statusCode === 429) {
      return sendError(reply, request, "RATE_LIMITED", "Terlalu banyak permintaan.", 429);
    }
    if (error instanceof ZodError) {
      return sendError(reply, request, "VALIDATION_ERROR", "Format data tidak valid.", 422);
    }
    if (isAppError(error)) {
      request.log.warn({ code: error.code, requestId: request.id }, "request_rejected");
      return sendError(reply, request, error.code, error.message, error.status, error.details);
    }
    request.log.error({ err: error, requestId: request.id }, "unhandled_error");
    return sendError(reply, request, "INTERNAL_ERROR", "Internal server error.", 500);
  });

  app.setNotFoundHandler((request, reply) => {
    return sendError(reply, request, "RESOURCE_NOT_FOUND", "Endpoint tidak ditemukan.", 404);
  });

  await registerRoutes(app);
  return app;
}
