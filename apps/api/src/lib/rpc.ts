import type { Supabase } from "./supabase/admin";
import { AppError } from "./errors";

const SAFE_RPC_MESSAGES = new Set([
  "TENANT_NOT_FOUND",
  "TENANT_NOT_WRITABLE",
  "TENANT_NOT_ACTIVE",
  "SETTINGS_MISSING",
  "ACTOR_NOT_MEMBER",
  "BRANCH_NOT_FOUND",
  "INVALID_SOURCE",
  "INVALID_ORDER_TYPE",
  "INVALID_PAYMENT_METHOD",
  "IDEMPOTENCY_REQUIRED",
  "INVALID_ITEM_COUNT",
  "INVALID_QUANTITY",
  "TOO_MANY_OPTIONS",
  "INVALID_OPTION",
  "REQUIRED_OPTION_MISSING",
  "PRODUCT_UNAVAILABLE",
  "MIN_ORDER_NOT_MET",
  "DISCOUNT_NOT_ALLOWED",
  "LICENSE_INACTIVE",
  "ORDERING_DISABLED",
]);

export function mapRpcError(error: { code?: string; message?: string; details?: string | null }): AppError {
  const message = error.message ?? "";
  if (SAFE_RPC_MESSAGES.has(message)) {
    return new AppError(message, message, message === "PRODUCT_UNAVAILABLE" || message === "LICENSE_INACTIVE" ? 409 : 422);
  }
  if (error.code === "23505") {
    return new AppError("CONFLICT", "Data sudah ada atau request diulang.", 409);
  }
  if (error.code === "23514") {
    return new AppError("VALIDATION_ERROR", "Data tidak memenuhi aturan database.", 422);
  }
  if (error.code === "42501") {
    return new AppError("FORBIDDEN", "Akses database ditolak.", 403);
  }
  if (error.code === "08000" || error.code === "08006" || error.code === "57014") {
    return new AppError("DATABASE_UNAVAILABLE", "Database tidak dapat diproses saat ini.", 503);
  }
  return new AppError("INTERNAL_ERROR", "Permintaan tidak dapat diproses.", 500, {
    provider_code: error.code ?? null,
  });
}

export async function invokeRpc<T>(
  supabase: Supabase,
  functionName: string,
  args: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.rpc(functionName, args);
  if (error) throw mapRpcError(error);
  return data as T;
}
