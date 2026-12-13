import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getAppUrl } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";

export const CASH_TOKEN_TTL_SECONDS = 15 * 60;

export function generateCashToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashCashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function cashStatusUrl(slug: string, publicToken: string, cashToken: string): string {
  return `${getAppUrl()}/order/${slug}/status/${publicToken}?cashToken=${encodeURIComponent(cashToken)}`;
}

export interface CreateCashTokenInput {
  tenantId: string;
  orderId: string;
  paymentId: string;
}

export interface CreatedCashToken {
  id: string;
  token: string;
  expiresAt: string;
}

export async function createCashConfirmationToken(
  admin: ReturnType<typeof createAdminClient>,
  input: CreateCashTokenInput,
): Promise<CreatedCashToken | null> {
  const token = generateCashToken();
  const { data, error } = await admin.rpc("create_cash_confirmation_token", {
    p_tenant_id: input.tenantId,
    p_order_id: input.orderId,
    p_payment_id: input.paymentId,
    p_token_hash: hashCashToken(token),
    p_ttl_seconds: CASH_TOKEN_TTL_SECONDS,
  });
  if (error) {
    console.error("[cash] gagal membuat token konfirmasi:", error.message);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id || !row?.expires_at) return null;
  return { id: String(row.id), token, expiresAt: String(row.expires_at) };
}

export interface CashTokenRecord {
  token: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

export async function getCashConfirmationToken(
  admin: ReturnType<typeof createAdminClient>,
  input: { tenantId: string; orderId: string; token: string },
): Promise<CashTokenRecord | null> {
  const { data, error } = await admin
    .from("cash_confirmation_tokens")
    .select("id, expires_at, used_at, revoked_at")
    .eq("token_hash", hashCashToken(input.token))
    .eq("order_id", input.orderId)
    .eq("tenant_id", input.tenantId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    token: input.token,
    expiresAt: String(data.expires_at),
    usedAt: data.used_at ? String(data.used_at) : null,
    revokedAt: data.revoked_at ? String(data.revoked_at) : null,
  };
}