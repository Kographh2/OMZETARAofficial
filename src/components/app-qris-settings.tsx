import { requireTenantAdmin } from "@/lib/tenant";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { BranchQris } from "./branch-qris";

export async function AppQrisSettings({
  platform = false,
}: {
  platform?: boolean;
}) {
  const ctx = platform ? null : await requireTenantAdmin();
  if (platform) await requireSuperAdmin();
  const db = createAdminClient();
  const bound = process.env.BINDERPAY_MERCHANT_TENANT_ID?.trim();
  const { data: row, error } = await db
    .from("pos_qris_owner")
    .select("tenant_id")
    .eq("singleton", true)
    .maybeSingle();
  if (error || (bound && row && bound !== row.tenant_id))
    return <BranchQris branches={null} owner={null} />;
  const owner = bound || row?.tenant_id || null;
  if (ctx) {
    const web = await createServerSupabase();
    const [locations, flags] = await Promise.all([
      web
        .from("branches")
        .select("id,name,is_active")
        .eq("tenant_id", ctx.tenant.id)
        .order("name"),
      web
        .from("pos_branch_qris")
        .select("branch_id,enabled")
        .eq("tenant_id", ctx.tenant.id),
    ]);
    const on = new Set(
      flags.data?.filter((f) => f.enabled).map((f) => f.branch_id),
    );
    return (
      <BranchQris
        owner={owner === ctx.tenant.id ? owner : null}
        writable={ctx.access.canWrite}
        branches={
          locations.error || flags.error
            ? null
            : locations.data.map((b) => ({
                id: b.id,
                name: b.name,
                active: b.is_active,
                tenantId: ctx.tenant.id,
                enabled: on.has(b.id),
              }))
        }
      />
    );
  }
  let targets = db
    .from("pos_activation_targets")
    .select("tenant_id,tenant_name,branch_id,branch_name")
    .order("tenant_name")
    .order("branch_name");
  if (owner) targets = targets.eq("tenant_id", owner);
  const locations = await targets;
  const flags = owner
    ? await db
        .from("pos_branch_qris")
        .select("branch_id,enabled")
        .eq("tenant_id", owner)
    : null;
  const on = new Set(
    flags?.data?.filter((f) => f.enabled).map((f) => f.branch_id),
  );
  const unique = new Map(locations.data?.map((b) => [b.branch_id, b]));
  return (
    <BranchQris
      platform
      owner={owner}
      branches={
        locations.error || flags?.error
          ? null
          : Array.from(unique.values(), (b) => ({
              id: b.branch_id,
              name: b.branch_name,
              store: b.tenant_name,
              tenantId: b.tenant_id,
              enabled: on.has(b.branch_id),
              active: true,
            }))
      }
    />
  );
}
