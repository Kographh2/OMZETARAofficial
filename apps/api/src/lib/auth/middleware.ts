import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Supabase } from "../supabase/admin";
import type { ApiEnv } from "../../config/env";
import { resolveApiCredential } from "./credentials";
import { bearerToken } from "./jwt";
import {
  resolveTenant,
  resolveUserPrincipal,
  ALL_PLATFORM_PERMISSIONS,
  type Principal,
  type TenantContext,
} from "./context";
import { AppError, unauthorized } from "../errors";

export interface AuthOptions {
  tenant?: boolean;
  branch?: boolean;
  permission?: string;
  write?: boolean;
  platform?: boolean;
}

export interface RequestAuth {
  principal: Principal;
  tenantContext?: TenantContext;
}

declare module "fastify" {
  interface Request {
    principal?: Principal;
    tenantContext?: TenantContext;
    errorCode?: string;
  }
  interface FastifyInstance {
    supabase: Supabase;
    env: ApiEnv;
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
  options: AuthOptions = {},
): Promise<void> {
  const supabase = request.server.supabase;
  const env = request.server.env;
  const apiKey = request.headers["x-api-key"];
  const token = bearerToken(request);

  let principal: Principal;
  if (typeof apiKey === "string" && apiKey.length > 0) {
    principal = (await resolveApiCredential(supabase, apiKey)) ?? (() => {
      throw unauthorized("API key tidak valid, sudah ditarik, atau kedaluwarsa.");
    })();
  } else if (token) {
    principal = await resolveUserPrincipal(supabase, token, env);
  } else {
    throw unauthorized("Bearer token atau API key diperlukan.");
  }

  request.principal = principal;

  if (options.platform) {
    if (principal.kind !== "user" || !principal.isPlatformAdmin) {
      throw new AppError("FORBIDDEN", "Hanya SUPER ADMIN platform yang dapat mengakses modul API management.", 403);
    }
    if (options.permission && !ALL_PLATFORM_PERMISSIONS.includes(options.permission)) {
      throw new AppError("FORBIDDEN", "Permission platform tidak valid.", 403);
    }
    return;
  }

  if (!options.tenant) return;

  const headerTenant = request.headers["x-tenant-id"];
  const headerBranch = request.headers["x-branch-id"];
  const tenantContext = await resolveTenant(supabase, principal, {
    tenantId: typeof headerTenant === "string" ? headerTenant : null,
    branchId: typeof headerBranch === "string" ? headerBranch : null,
  });

  if (tenantContext.role === "cashier") {
    const device = request.headers["x-device-token"];
    if (typeof device !== "string" || !device.startsWith("pos_")) {
      throw new AppError("DEVICE_REQUIRED", "Aktivasi perangkat kasir diperlukan.", 403);
    }
    const { data, error } = await supabase.from("pos_live_tokens").select("branch_id")
      .eq("tenant_id", tenantContext.tenant.id).eq("branch_id", tenantContext.branch?.id)
      .eq("token_hash", createHash("sha256").update(device).digest("hex")).maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memeriksa perangkat.", 503);
    if (!data) throw new AppError("DEVICE_REQUIRED", "Perangkat tidak aktif untuk cabang ini.", 403);
  }

  if (options.permission) {
    if (!tenantContext.permissions.includes(options.permission)) {
      throw new AppError("FORBIDDEN", "Anda tidak memiliki permission tersebut.", 403);
    }
  }
  if (options.branch && !tenantContext.branch) {
    throw new AppError("FORBIDDEN", "Cabang diperlukan untuk operasi ini.", 403);
  }
  if (options.write) {
    const status = String(tenantContext.tenant.status ?? "");
    if (["suspended", "blocked", "closed", "read_only"].includes(status)) {
      throw new AppError("FORBIDDEN", "Tenant tidak dapat menerima operasi tulis saat ini.", 403);
    }
  }

  request.tenantContext = tenantContext;
}

export function tenantHeader(request: FastifyRequest): string | undefined {
  const value = request.headers["x-tenant-id"];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function auth(options: AuthOptions = {}) {
  return (request: FastifyRequest, reply: FastifyReply) => authenticate(request, reply, options);
}

export function requireUserPrincipal(request: FastifyRequest): { userId: string } {
  const principal = request.principal;
  if (!principal || principal.kind !== "user") {
    throw new AppError("FORBIDDEN", "Aksi ini memerlukan pengguna terautentikasi.", 403);
  }
  return principal;
}
