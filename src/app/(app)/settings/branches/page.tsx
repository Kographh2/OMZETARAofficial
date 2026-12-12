import { requireTenantContext } from "@/lib/tenant";
import type { TenantSettings } from "@/lib/types";
import { defaultTenantSettings } from "@/lib/tenant-defaults";
import { createServerSupabase } from "@/lib/supabase/server";
import { BranchSettingsForm, type BranchSettingsValues } from "../branch-settings-form";

export const metadata = { title: "Pengaturan cabang" };

function resolveTenantSettings(value: unknown, tenantId: string): TenantSettings {
  if (typeof value === "function") {
    return (value as (id: string) => TenantSettings)(tenantId);
  }
  return ((value as TenantSettings | null) ?? defaultTenantSettings(tenantId));
}

export default async function BranchesPage() {
  const context = await requireTenantContext();
  const supabase = await createServerSupabase();

  const [{ data: branches }, { data: branchSettings }, { data: staff }] = await Promise.all([
    supabase.from("branches").select("id, name, code, is_active").eq("tenant_id", context.tenant.id).order("name"),
    supabase.from("branch_settings").select("*").eq("tenant_id", context.tenant.id),
    supabase.from("staff_profiles").select("branch_id, can_manage_branch_settings").eq("tenant_id", context.tenant.id).eq("user_id", context.user.id).maybeSingle(),
  ]);

  const settingsById = new Map(
    ((branchSettings ?? []) as Record<string, unknown>[]).map((row) => [row.branch_id as string, row]),
  );
  const fallback = resolveTenantSettings(context.settings, context.tenant.id);

  const cards = (branches ?? []).map((branch) => {
    const row = settingsById.get(branch.id) ?? {};
    const staffRow = staff as { branch_id: string | null; can_manage_branch_settings: boolean } | null;
    const canEdit =
      context.isAdmin ||
      Boolean(staffRow?.can_manage_branch_settings && staffRow.branch_id === branch.id);

    const values: BranchSettingsValues = {
      id: branch.id,
      name: branch.name,
      taxEnabled: row.tax_enabled !== undefined ? Boolean(row.tax_enabled) : fallback.tax_enabled,
      taxName: String(row.tax_name ?? fallback.tax_name),
      taxPercent: row.tax_percent !== undefined ? Number(row.tax_percent) : fallback.tax_percent,
      serviceChargeEnabled:
        row.service_charge_enabled !== undefined
          ? Boolean(row.service_charge_enabled)
          : fallback.service_charge_enabled,
      serviceChargeMode:
        (row.service_charge_mode as "percent" | "amount" | undefined) ??
        fallback.service_charge_mode,
      serviceChargeValue:
        row.service_charge_value !== undefined
          ? Number(row.service_charge_value)
          : Number(fallback.service_charge_value ?? fallback.service_charge_percent),
      latitude: row.store_latitude != null ? Number(row.store_latitude) : null,
      longitude: row.store_longitude != null ? Number(row.store_longitude) : null,
      accuracyM: row.store_location_accuracy_m != null ? Number(row.store_location_accuracy_m) : null,
      updatedAt: (row.store_location_updated_at as string | null) ?? null,
    };

    return { branch, values, canEdit };
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-ink">Pengaturan cabang</h1>
        <p className="mt-1 text-sm text-muted">
          Setiap cabang dapat mengoverride pajak dan service charge. Lokasi cabang dipakai untuk geofence transaksi cabang.
        </p>
      </header>

      {!context.isAdmin && (
        <p className="rounded border border-line bg-paper px-3 py-2 text-xs text-muted">
          Anda hanya dapat mengubah cabang yang ditugaskan dan diberi hak “Kelola pengaturan cabang”.
        </p>
      )}

      {cards.length === 0 ? (
        <div className="rounded border border-line bg-white p-6 text-sm text-muted">
          Belum ada cabang untuk toko ini.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {cards.map(({ branch, values, canEdit }) => (
            <section key={branch.id} className="rounded border border-line bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">{branch.name}</h2>
                  <p className="text-2xs text-muted">
                    {branch.code ? `Kode ${branch.code}` : "Tanpa kode"} · {branch.is_active ? "Aktif" : "Nonaktif"}
                  </p>
                </div>
                {!canEdit ? <span className="text-2xs text-muted">Hanya lihat</span> : null}
              </div>
              <div className="mt-3">
                <BranchSettingsForm branch={values} canEdit={canEdit} />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
