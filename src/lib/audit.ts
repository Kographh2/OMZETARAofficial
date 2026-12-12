import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export interface AuditInput {
  actorUserId: string | null;
  tenantId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("audit_logs").insert({
      actor_user_id: input.actorUserId,
      tenant_id: input.tenantId ?? null,
      action: input.action,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      reason: input.reason ?? null,
      metadata_redacted: input.metadata ?? {},
    });
    if (error) {
      console.error("[audit] gagal menulis audit log:", error.message);
    }
  } catch (error) {
    console.error("[audit] admin client tidak tersedia:", error instanceof Error ? error.message : "unknown");
  }
}
