import { invoke } from "@tauri-apps/api/core";

export let installation: { token: string; tenant_id: string; branch_id: string } | undefined;
export function setInstallation(value: typeof installation) {
  installation = value;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  tenantId?: string;
  branchId?: string;
  idempotencyKey?: string;
  timeoutMs?: number;
  device?: string;
}

const BASE_URL = (
  import.meta.env.VITE_OMZETARA_API_BASE_URL as string | undefined
)?.trim() || "https://api.omzetara.biz.id";

export function apiBaseUrl(): string {
  return BASE_URL;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.device) headers["X-Device-Token"] = options.device;
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.tenantId) headers["X-Tenant-Id"] = options.tenantId;
    if (installation && options.tenantId) {
      headers["X-Device-Token"] = installation.token;
      headers["X-Branch-Id"] = installation.branch_id;
    }
    if (options.branchId && !installation) headers["X-Branch-Id"] = options.branchId;
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

    const method = options.method ?? "GET";
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    let response: {status:number; ok:boolean};
    let text: string;
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      const [status, raw] = await invoke<[number, string]>("api_request", {
        path, method, headers, body: body ?? "",
      });
      response = {status, ok: status >= 200 && status < 300};
      text = raw;
    } else {
      const web = await fetch(`${BASE_URL}${path}`, {
        method, headers, body, signal: controller.signal, redirect: "error",
      });
      response = web;
      text = await web.text();
    }
    let payload: unknown;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      throw new ApiError(
        "API_NOT_JSON",
        `Respons API bukan JSON (HTTP ${response.status}). Periksa alamat API ${BASE_URL}.`,
        response.status,
      );
    }

    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
      throw new ApiError(
        error?.code ?? `HTTP_${response.status}`,
        error?.message ?? `Permintaan gagal (HTTP ${response.status}).`,
        response.status,
      );
    }

    const envelope = payload as {
      success?: boolean;
      data?: unknown;
      error?: { code?: string; message?: string };
    } | null;
    if (envelope?.success === false) {
      throw new ApiError(
        envelope.error?.code ?? "API_ERROR",
        envelope.error?.message ?? "API mengembalikan status gagal.",
        response.status,
      );
    }

    return ((payload as { data?: unknown } | null)?.data ?? payload) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (typeof error === "string" && /^WINHTTP_\d+$/.test(error)) {
      const hint = error === "WINHTTP_12002" ? "Waktu tunggu habis." :
        error === "WINHTTP_12175" ? "Sertifikat HTTPS tidak dapat diverifikasi." :
        "Periksa jaringan dan alamat server.";
      throw new ApiError(error, `Koneksi ke ${BASE_URL} gagal. ${hint} (${error})`, 0);
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("TIMEOUT", "Permintaan API time out. Transaksi tidak dikonfirmasi.", 0);
    }
    throw new ApiError(
      "NETWORK_ERROR",
      "Tidak dapat terhubung ke API OMZETARA. Periksa koneksi dan status backend.",
      0,
    );
  } finally {
    clearTimeout(timer);
  }
}