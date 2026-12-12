"use server";

import { z } from "zod";
import { requireTenantContext } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";

const inputSchema = z.object({
  eventId: z.string().uuid(),
  status: z.enum(["consumed", "rejected"]),
});

export async function acknowledgeScanEventAction(
  eventId: string,
  status: "consumed" | "rejected",
): Promise<{ ok: boolean }> {
  const parsed = inputSchema.safeParse({ eventId, status });
  if (!parsed.success) return { ok: false };

  const context = await requireTenantContext();
  if (!context.access.canWrite) return { ok: false };

  const admin = createAdminClient();
  const { data } = await admin
    .from("scanner_scan_events")
    .update({
      status: parsed.data.status,
      consumed_at: new Date().toISOString(),
      consumed_by: context.user.id,
    })
    .eq("id", parsed.data.eventId)
    .eq("tenant_id", context.tenant.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  return { ok: Boolean(data) };
}
