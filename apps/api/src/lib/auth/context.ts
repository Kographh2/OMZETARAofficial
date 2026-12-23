import type { Supabase } from "../supabase/admin";
import type { ApiEnv } from "../../config/env";
import { verifySupabaseToken } from "./jwt";
import { AppError, forbidden, notFound } from "../errors";

export type TenantRole = "tenant_admin" | "cashier";

export interface UserPrincipal {
  kind: "user";
  userId: string;
  email?: string;
  isPlatformAdmin: boolean;
}

export interface CredentialPrincipal {
  kind: "credential";
  credentialId: string;
  appId: string;
  scopes: string[];
  allowedTenantIds: string[];
}

export type Principal = UserPrincipal | CredentialPrincipal;

export interface TenantContext {
  tenant: Record<string, unknown>;
  membership: Record<string, unknown>;
  branch?: Record<string, unknown>;
  role: TenantRole;
  permissions: string[];
  principal: Principal;
}

const ALL_TENANT_PERMISSIONS = [
  "tenants:read",
  "tenants:write",
  "branches:read",
  "branches:write",
  "products:read",
  "products:write",
  "inventory:read",
  "inventory:write",
  "orders:read",
  "orders:write",
  "orders:cancel",
  "transactions:read",
  "transactions:refund",
  "payments:read",
  "payments:write",
  "devices:read",
  "devices:write",
  "devices:manage",
  "customer_displays:read",
  "customer_displays:manage",
  "settings:read",
  "settings:write",
] as const;

const CASHIER_PERMISSIONS = new Set<string>([
  "products:read",
  "inventory:read",
  "orders:read",
  "orders:write",
  "orders:cancel",
  "transactions:read",
  "payments:read",
  "payments:write",
]);

const PLATFORM_PERMISSIONS = [
  "platform.api.view",
  "platform.api.manage",
  "platform.api.credentials.manage",
  "platform.api.logs.view",
  "platform.api.webhooks.manage",
  "platform.api.integrations.manage",
  "platform.api.rate_limits.manage",
] as const;

export const ALL_PLATFORM_PERMISSIONS: string[] = [...PLATFORM_PERMISSIONS];

export function permissionsFor(
  principal: Principal,
  membership?: Record<string, unknown>,
): string[] {
  if (principal.kind === "credential") return [...principal.scopes];
  if (principal.isPlatformAdmin) return [...ALL_PLATFORM_PERMISSIONS];
  const role = membership?.role as TenantRole | undefined;
  if (role === "tenant_admin") return [...ALL_TENANT_PERMISSIONS];
  if (role === "cashier") return [...CASHIER_PERMISSIONS];
  return [];
}

export async function resolveUserPrincipal(
  supabase: Supabase,
  token: string,
  env: ApiEnv,
): Promise<UserPrincipal> {
  const payload = await verifySupabaseToken(token, env);
  const { data: admin } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", payload.sub)
    .maybeSingle();

  const userId = payload.sub;
  if (!userId) throw new AppError("TOKEN_INVALID", "Token tidak memiliki identitas pengguna.", 401);

  return {
    kind: "user",
    userId,
    email: typeof payload.email === "string" ? payload.email : undefined,
    isPlatformAdmin: Boolean(admin),
  };
}

function assertPermission(context: TenantContext, permission: string): void {
  if (!context.permissions.includes(permission)) {
    throw forbidden("Anda tidak memiliki permission tersebut.");
  }
}

export async function resolveTenant(
  supabase: Supabase,
  principal: Principal,
  options: { tenantId?: string | null; branchId?: string | null } = {},
): Promise<TenantContext> {
  const requestedTenantId = options.tenantId?.trim() || null;
  const requestedBranchId = options.branchId?.trim() || null;

  if (principal.kind === "credential") {
    const allowed = principal.allowedTenantIds;
    if (allowed.length === 0) {
      throw forbidden("Credential ini tidak memiliki akses tenant.");
    }
    if (requestedTenantId) {
      if (!allowed.includes(requestedTenantId)) {
        throw forbidden("Credential ini tidak memiliki akses tenant tersebut.");
      }
    } else if (allowed.length > 1) {
      throw new AppError(
        "TENANT_REQUIRED",
        "Pilih tenant dengan header X-Tenant-Id.",
        409,
        { allowed_tenant_ids: allowed },
      );
    }
    const tenantId = requestedTenantId ?? allowed[0];
    const { data: tenant } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle();
    if (!tenant) throw notFound("Tenant tidak ditemukan.");

    let branch: Record<string, unknown> | undefined;
    if (requestedBranchId) {
      const { data: candidate } = await supabase
        .from("branches")
        .select("*")
        .eq("id", requestedBranchId)
        .eq("tenant_id", tenantId)
        .eq("is_active", true)
        .maybeSingle();
      if (!candidate) throw notFound("Cabang tidak ditemukan.");
      branch = candidate;
    }

    return {
      tenant: tenant as Record<string, unknown>,
      membership: { role: "tenant_admin", tenant_id: tenantId, is_active: true },
      branch,
      role: "tenant_admin",
      permissions: principal.scopes,
      principal,
    };
  }

  const { data: memberships, error } = await supabase
    .from("tenant_memberships")
    .select("id,tenant_id,role,is_active")
    .eq("user_id", principal.userId)
    .eq("is_active", true);

  if (error) throw new AppError("DATABASE_UNAVAILABLE", "Gagal membaca membership tenant.", 503);
  if (!memberships || memberships.length === 0) {
    throw forbidden("Akun ini tidak memiliki membership tenant aktif.");
  }

  let selected = memberships;
  if (requestedTenantId) {
    selected = memberships.filter((row) => row.tenant_id === requestedTenantId);
    if (selected.length === 0) {
      throw forbidden("Akun ini bukan member tenant tersebut.");
    }
  } else if (memberships.length > 1) {
    throw new AppError(
      "TENANT_REQUIRED",
      "Pilih tenant dengan header X-Tenant-Id.",
      409,
      { allowed_tenant_ids: memberships.map((row) => row.tenant_id) },
    );
  }

  const membership = selected[0];
  const { data: tenant } = await supabase
    .from("tenants")
    .select("*")
    .eq("id", membership.tenant_id)
    .maybeSingle();
  if (!tenant) throw notFound("Tenant tidak ditemukan.");

  let branch: Record<string, unknown> | undefined;
  if (requestedBranchId) {
    const { data: candidate } = await supabase
      .from("branches")
      .select("*")
      .eq("id", requestedBranchId)
      .eq("tenant_id", membership.tenant_id)
      .eq("is_active", true)
      .maybeSingle();
    if (!candidate) throw notFound("Cabang tidak ditemukan.");
    if (membership.role === "cashier") {
      const { data: staff } = await supabase
        .from("staff_profiles")
        .select("branch_id")
        .eq("tenant_id", membership.tenant_id)
        .eq("user_id", principal.userId)
        .maybeSingle();
      if (!staff || staff.branch_id !== requestedBranchId) {
        throw forbidden("Kasir hanya dapat mengakses cabang yang ditugaskan.");
      }
    }
    branch = candidate;
  } else if (membership.role === "cashier") {
    const { data: staff } = await supabase
      .from("staff_profiles")
      .select("branch_id")
      .eq("tenant_id", membership.tenant_id)
      .eq("user_id", principal.userId)
      .maybeSingle();
    if (!staff?.branch_id) throw forbidden("Cabang kasir belum ditetapkan.");
    const { data: candidate } = await supabase
      .from("branches")
      .select("*")
      .eq("id", staff.branch_id)
      .eq("tenant_id", membership.tenant_id)
      .eq("is_active", true)
      .maybeSingle();
    if (!candidate) throw notFound("Cabang kasir tidak aktif.");
    branch = candidate;
  }

  const context: TenantContext = {
    tenant: tenant as Record<string, unknown>,
    membership: membership as Record<string, unknown>,
    branch,
    role: membership.role as TenantRole,
    permissions: permissionsFor(principal, membership),
    principal,
  };
  return context;
}

export function requirePermission(context: TenantContext, permission: string): void {
  assertPermission(context, permission);
}

export function requireBranch(context: TenantContext): Record<string, unknown> {
  if (!context.branch) throw forbidden("Cabang diperlukan untuk operasi ini.");
  return context.branch;
}

export function assertTenantWritable(context: TenantContext): void {
  const status = String(context.tenant.status ?? "");
  if (["suspended", "blocked", "closed", "read_only"].includes(status)) {
    throw forbidden("Tenant tidak dapat menerima transaksi saat ini.");
  }
}
