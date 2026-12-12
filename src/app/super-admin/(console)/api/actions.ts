"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  callAdminApi,
  apiErrorMessage,
} from "@/lib/api-admin";
import { requireSuperAdmin } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import type {
  ActionState,
  ApiApplication,
  ApiCredential,
  ApiLog,
} from "@/lib/api-admin-types";
import { idleActionState } from "@/lib/api-admin-types";
import { firstIssue } from "@/lib/validation";

const applicationSchema = z.object({
  name: z.string().trim().min(2, "Nama aplikasi minimal 2 karakter.").max(120),
  type: z.enum(["pos_web", "pos_desktop", "pos_tablet", "customer_display", "storefront", "internal", "third_party"]),
  allowedScopes: z.string().trim().max(1000),
});

const credentialSchema = z.object({
  applicationId: z.string().uuid("ID aplikasi tidak valid."),
  name: z.string().trim().min(1, "Nama credential wajib diisi.").max(120),
  scopes: z.string().trim().max(1000),
  allowedTenantIds: z.array(z.string().uuid("ID tenant tidak valid.")).min(1, "Pilih minimal satu tenant.").max(500),
  expiresAt: z.string().optional(),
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
    .min(1, "Tambahkan minimal satu aturan rate limit.")
    .max(200, "Maksimal 200 aturan."),
});

function scopes(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(/[\s,]+/)
    .map((scope) => scope.trim())
    .filter(Boolean)
    .slice(0, 100);
}

function optionalExpiresAt(value: FormDataEntryValue | null): string | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) return undefined;
  const withSeconds = raw.includes(":") ? raw : `${raw}:00`;
  const date = new Date(`${withSeconds}+07:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export async function createApplicationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const path = "/super-admin/api";
  try {
    const parsed = applicationSchema.safeParse({
      name: formData.get("name"),
      type: formData.get("type"),
      allowedScopes: formData.get("allowedScopes"),
    });
    if (!parsed.success) return { status: "error", message: firstIssue(parsed.error) };

    const session = await requireSuperAdmin();
    const result = await callAdminApi<{ application: ApiApplication }>("/v1/admin/api/applications", {
      method: "POST",
      body: {
        name: parsed.data.name,
        type: parsed.data.type,
        allowed_scopes: scopes(parsed.data.allowedScopes),
      },
    });
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.api.application_created",
      targetType: "api_application",
      targetId: result.application.id,
      metadata: { name: result.application.name, type: result.application.type },
    });
    revalidatePath(path);
    return { status: "success", message: "Aplikasi API berhasil didaftarkan." };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function createCredentialAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const path = "/super-admin/api";
  try {
    const parsed = credentialSchema.safeParse({
      applicationId: formData.get("applicationId"),
      name: formData.get("name"),
      scopes: formData.get("scopes"),
      allowedTenantIds: formData.getAll("allowedTenantIds").map((value) => String(value)),
      expiresAt: optionalExpiresAt(formData.get("expiresAt")),
    });
    if (!parsed.success) return { status: "error", message: firstIssue(parsed.error) };

    const session = await requireSuperAdmin();
    const result = await callAdminApi<{ credential: ApiCredential; api_key: string }>(
      "/v1/admin/api/credentials",
      {
        method: "POST",
        body: {
          application_id: parsed.data.applicationId,
          name: parsed.data.name,
          scopes: scopes(parsed.data.scopes),
          allowed_tenant_ids: parsed.data.allowedTenantIds,
          expires_at: parsed.data.expiresAt ?? null,
        },
      },
    );
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.api.credential_created",
      targetType: "api_credential",
      targetId: result.credential.id,
      metadata: { application_id: result.credential.application_id, scopes: result.credential.scopes },
    });
    revalidatePath(path);
    return {
      status: "success",
      message: "Credential dibuat. Simpan API key sekarang; nilai ini tidak akan ditampilkan lagi.",
      secret: result.api_key,
    };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function rotateCredentialAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const path = "/super-admin/api";
  try {
    const credentialId = String(formData.get("credentialId") ?? "");
    if (!credentialId) return { status: "error", message: "Pilih credential terlebih dahulu." };

    const session = await requireSuperAdmin();
    const result = await callAdminApi<{ credential: ApiCredential; api_key: string }>(
      `/v1/admin/api/credentials/${encodeURIComponent(credentialId)}/rotate`,
      { method: "POST" },
    );
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.api.credential_rotated",
      targetType: "api_credential",
      targetId: credentialId,
      metadata: { application_id: result.credential.application_id },
    });
    revalidatePath(path);
    return {
      status: "success",
      message: "Credential dirotasi. API key lama tidak lagi berlaku.",
      secret: result.api_key,
    };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function revokeCredentialAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const path = "/super-admin/api";
  try {
    const credentialId = String(formData.get("credentialId") ?? "");
    if (!credentialId) return { status: "error", message: "Pilih credential terlebih dahulu." };

    const session = await requireSuperAdmin();
    await callAdminApi(`/v1/admin/api/credentials/${encodeURIComponent(credentialId)}/revoke`, {
      method: "POST",
    });
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.api.credential_revoked",
      targetType: "api_credential",
      targetId: credentialId,
    });
    revalidatePath(path);
    return { status: "success", message: "Credential dicabut dan tidak dapat digunakan lagi." };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function loadCredentialUsageAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const credentialId = String(formData.get("credentialId") ?? "");
    if (!credentialId) return { status: "error", message: "Pilih credential terlebih dahulu." };

    const result = await callAdminApi<{ usage: ApiLog[] }>(
      `/v1/admin/api/credentials/${encodeURIComponent(credentialId)}/usage`,
    );
    return { status: "success", message: "Riwayat pemakaian dimuat.", data: result.usage };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function updateRateLimitsAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const path = "/super-admin/api";
  try {
    const raw = String(formData.get("limits") ?? "");
    let parsedLimits: unknown;
    try {
      parsedLimits = JSON.parse(raw);
    } catch {
      return { status: "error", message: "Data rate limit tidak valid." };
    }

    const parsed = rateLimitSchema.safeParse(parsedLimits);
    if (!parsed.success) return { status: "error", message: firstIssue(parsed.error) };

    const session = await requireSuperAdmin();
    await callAdminApi("/v1/admin/api/rate-limits", {
      method: "PUT",
      body: { limits: parsed.data.limits },
    });
    await writeAuditLog({
      actorUserId: session.user.id,
      action: "platform.api.rate_limits_updated",
      targetType: "api_rate_limits",
      metadata: { count: parsed.data.limits.length },
    });
    revalidatePath(path);
    return { status: "success", message: "Konfigurasi rate limit diperbarui." };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}

export async function runApiRequestAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const method = String(formData.get("method") ?? "GET").toUpperCase();
    const path = String(formData.get("path") ?? "").trim();
    const bodyRaw = String(formData.get("body") ?? "").trim();

    if (!path.startsWith("/v1/") || path.includes("..")) {
      return { status: "error", message: "Path harus dimulai dengan /v1/ dan tidak boleh memuat '..'." };
    }
    const isAdmin = path.startsWith("/v1/admin/api/");
    const isHealth = path === "/v1/health";
    if (!isAdmin && !isHealth) {
      return { status: "error", message: "Tester hanya untuk /v1/health dan endpoint /v1/admin/api/." };
    }
    if (method !== "GET" && method !== "HEAD" && !isHealth) {
      return { status: "error", message: "Tester hanya mendukung GET untuk endpoint admin." };
    }

    let body: unknown | undefined;
    if (bodyRaw) {
      try {
        body = JSON.parse(bodyRaw) as unknown;
      } catch {
        return { status: "error", message: "Body harus berupa JSON valid." };
      }
    }

    const result = await callAdminApi(path, { method, body });
    return { status: "success", message: "Respons API diterima.", data: result };
  } catch (error) {
    return { status: "error", message: apiErrorMessage(error) };
  }
}