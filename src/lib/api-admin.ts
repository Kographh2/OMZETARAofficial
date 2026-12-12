import "server-only";
import { requireSuperAdmin } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";

export class ApiAdminError extends Error {
  constructor(
    message: string,
    readonly status = 502,
    readonly code = "API_ERROR",
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiAdminError";
  }
}

export interface AdminApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

function asErrorPayload(payload: unknown): { code?: string; message?: string; details?: unknown } {
  if (!payload || typeof payload !== "object") return {};
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== "object") return {};
  const candidate = error as { code?: unknown; message?: unknown; details?: unknown };
  return {
    code: typeof candidate.code === "string" ? candidate.code : undefined,
    message: typeof candidate.message === "string" ? candidate.message : undefined,
    details: candidate.details,
  };
}

export async function callAdminApi<T>(path: string, request: AdminApiRequest = {}): Promise<T> {
  await requireSuperAdmin();

  const supabase = await createServerSupabase();
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token) {
    throw new ApiAdminError("Sesi tidak valid. Silakan masuk kembali.", 401, "UNAUTHORIZED");
  }

  const base = getApiBaseUrl();
  const headers = new Headers(request.headers);
  headers.set("accept", "application/json");
  headers.set("authorization", `Bearer ${session.access_token}`);
  if (request.body !== undefined) headers.set("content-type", "application/json");

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: request.method ?? "GET",
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiAdminError(
      `Tidak dapat terhubung ke API platform di ${base}. Pastikan backend API berjalan dan API_BASE_URL benar.`,
      502,
      "API_UNREACHABLE",
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = { success: false, error: { code: "INVALID_JSON", message: "Respons API bukan JSON." } };
    }
  }

  const error = asErrorPayload(payload);
  if (
    !response.ok ||
    (payload && typeof payload === "object" && (payload as { success?: unknown }).success === false)
  ) {
    throw new ApiAdminError(
      error.message ?? `Request API gagal (${response.status}).`,
      response.status >= 400 && response.status < 600 ? response.status : 502,
      error.code ?? "API_ERROR",
      error.details,
    );
  }

  const envelope = payload as { success?: unknown; data?: unknown } | null;
  if (envelope && typeof envelope === "object" && envelope.success === true && "data" in envelope) {
    return envelope.data as T;
  }

  return payload as T;
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiAdminError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan yang tidak diketahui.";
}