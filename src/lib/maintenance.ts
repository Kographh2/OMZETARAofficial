import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const stages = {
  scheduled: "Pemeliharaan terjadwal",
  working: "Perbaikan berlangsung",
  checking: "Pemeriksaan akhir",
} as const;
export const progressSchema = z.record(
  z.string(),
  z.object({ message: z.string().max(350), at: z.string() }),
);
export function statusTime(at: string) {
  return (
    new Date(at).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "medium",
      timeStyle: "short",
    }) + " WIB"
  );
}
export const maintenanceSchema = z.object({
  steps: progressSchema.optional(),
  web: z.boolean(),
  app: z.boolean(),
  status: z.enum(["scheduled", "working", "checking"]),
  message: z.string().max(350),
  revision: z.string().uuid(),
  exempt: z.boolean(),
});
export type Maintenance = z.infer<typeof maintenanceSchema>;

export function isWebPage(path: string) {
  if (path.startsWith("/api/"))
    return /^\/api\/(?:reports|scanner|points|order-progress)(?:\/|$)/.test(
      path,
    );
  return (
    !/^\/(?:v1|auth|_next|downloads|health|login|maintenance|status)(?:\/|$)/i.test(
      path,
    ) &&
    !/\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|otf|mp4|webm|wav|mp3|webmanifest|js|css|txt|xml)$/i.test(
      path,
    )
  );
}
export function blocked(state: Maintenance | null) {
  return !!state?.web && !state.exempt;
}
export async function readMaintenance(
  db: SupabaseClient,
): Promise<Maintenance | null> {
  try {
    const { data, error } = await db
      .rpc("read_maintenance")
      .abortSignal(AbortSignal.timeout(4000));
    if (error) return null;
    const parsed = maintenanceSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
