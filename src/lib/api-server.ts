import "server-only";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../apps/api/src/app";
import { parseEnv, type ApiEnv } from "../../apps/api/src/config/env";
import { createAdminClient } from "../../apps/api/src/lib/supabase/admin";

/**
 * Adapts the standalone Fastify API (`apps/api`) to Next.js route handlers so
 * the same API contract is served from `api.omzetara.biz.id` by the Vercel
 * deployment that also hosts the web app.
 *
 * The Fastify instance stays the single implementation: route handlers only
 * translate the incoming Request/Response and call `app.inject`.
 */

interface ApiRuntime {
  app: FastifyInstance;
  unconfigured: boolean;
}

let runtimePromise: Promise<ApiRuntime> | null = null;

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function jsonResponse(status: number, code: string, message: string): Response {
  return Response.json(
    {
      success: false,
      error: { code, message },
      meta: { timestamp: new Date().toISOString() },
    },
    { status, headers: { "cache-control": "no-store" } },
  );
}

function loadEnv(): ApiEnv {
  // Vercel/web deployments often only provide NEXT_PUBLIC_SUPABASE_URL; the
  // Fastify API contract uses SUPABASE_URL. Keep the explicit variable as the
  // source of truth when both are present.
  return parseEnv({
    ...process.env,
    SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
  } as NodeJS.ProcessEnv);
}

async function getRuntime(): Promise<ApiRuntime> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const env = loadEnv();
      const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
      const supabase = configured
        ? createAdminClient(env)
        : createAdminClient({
            ...env,
            SUPABASE_URL: env.SUPABASE_URL ?? "https://invalid.supabase.co",
            SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY ?? "placeholder",
          } as never);

      const app = await buildApp({ env, supabase });
      await app.ready();

      return { app, unconfigured: !configured && !env.API_ALLOW_UNCONFIGURED };
    })().catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

function targetUrl(request: Request): URL {
  return new URL(request.url);
}

function forwardHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};

  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(lower) ||
      lower === "content-length" ||
      lower === "accept-encoding"
    ) {
      return;
    }
    headers[key] = value;
  });

  headers.accept ??= "application/json";
  if (!headers["content-type"] && request.method !== "GET" && request.method !== "HEAD") {
    headers["content-type"] = "application/json";
  }

  return headers;
}

interface InjectResult {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

function toResponse(result: InjectResult): Response {
  const headers = new Headers();

  for (const [key, value] of Object.entries(result.headers)) {
    if (!value) continue;
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === "content-length") continue;

    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json; charset=utf-8");
  }
  headers.set("cache-control", "no-store");

  const body = result.statusCode === 204 || result.statusCode === 304 ? null : result.body;

  return new Response(body, { status: result.statusCode, headers });
}

export async function handleApiRequest(request: Request): Promise<Response> {
  const url = targetUrl(request);

  try {
    const runtime = await getRuntime();

    if (runtime.unconfigured) {
      if (url.pathname === "/health" || url.pathname === "/health/live") {
        // Liveness endpoints must stay available even when dependencies are not
        // configured, so orchestration can distinguish "booting" from "down".
      } else if (url.pathname === "/health/ready") {
        return jsonResponse(
          503,
          "SERVICE_UNAVAILABLE",
          "API belum terkonfigurasi (SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY).",
        );
      } else {
        return jsonResponse(
          503,
          "SERVICE_UNAVAILABLE",
          "API belum terkonfigurasi. Pastikan SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY tersedia.",
        );
      }
    }

    const payload =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.text();

    const inject = runtime.app.inject.bind(runtime.app) as unknown as (options: {
      method: string;
      url: string;
      headers: Record<string, string>;
      payload?: string;
      remoteAddress?: string;
    }) => Promise<InjectResult>;

    const headers = forwardHeaders(request);
    if (!headers.host) headers.host = url.host;

    const result = await inject({
      method: request.method,
      url: `${url.pathname}${url.search}`,
      headers,
      payload,
      remoteAddress:
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0",
    });

    return toResponse(result);
  } catch (error) {
    console.error("[api-server] adapter error:", error);
    return jsonResponse(
      503,
      "API_UNAVAILABLE",
      "Backend API tidak dapat dijalankan atau tidak merespons. Periksa konfigurasi server dan proses apps/api.",
    );
  }
}