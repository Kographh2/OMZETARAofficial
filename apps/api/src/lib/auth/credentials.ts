import { createHash, randomBytes } from "node:crypto";
import type { Supabase } from "../supabase/admin";
import type { Principal } from "./context";

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function generateApiKey(): string {
  return `omz_live_${randomBytes(32).toString("base64url")}`;
}

export function apiKeyPrefix(key: string): string {
  return key.slice(0, 12);
}

export async function resolveApiCredential(supabase: Supabase, rawKey: string): Promise<Principal | null> {
  if (rawKey.length < 24) return null;

  const prefix = apiKeyPrefix(rawKey);
  const hash = hashSecret(rawKey);

  const { data: row, error } = await supabase
    .from("api_credentials")
    .select("id,application_id,key_prefix,key_hash,scopes,allowed_tenant_ids,expires_at,revoked_at")
    .eq("key_prefix", prefix)
    .eq("key_hash", hash)
    .maybeSingle();

  if (error || !row) return null;
  if (row.revoked_at) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return null;

  const { data: app } = await supabase
    .from("api_applications")
    .select("id,status")
    .eq("id", row.application_id)
    .maybeSingle();

  if (!app || app.status !== "active") return null;

  void Promise.resolve(
    supabase
      .from("api_credentials")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", row.id),
  )
    .then(() => undefined)
    .catch(() => undefined);

  return {
    kind: "credential",
    credentialId: row.id,
    appId: row.application_id,
    scopes: (row.scopes as string[] | null) ?? [],
    allowedTenantIds: (row.allowed_tenant_ids as string[] | null) ?? [],
  };
}
