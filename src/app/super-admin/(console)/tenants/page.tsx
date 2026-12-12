import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Tenant" };

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  ordering_enabled: boolean;
  created_at: string;
}
interface LicenseRow {
  tenant_id: string;
  plan_id: string | null;
  status: string;
  expires_at: string | null;
  created_at: string;
}
interface PlanRow {
  id: string;
  name: string;
}

function tone(status: string): "positive" | "warning" | "danger" | "neutral" {
  if (status === "active") return "positive";
  if (status === "suspended" || status === "blocked") return "danger";
  if (status === "read_only" || status === "grace_period" || status === "past_due") return "warning";
  return "neutral";
}

export default async function TenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const admin = createAdminClient();
  let query = admin
    .from("tenants")
    .select("id, name, slug, status, ordering_enabled, created_at")
    .order("created_at", { ascending: false });
  if (q) query = query.or(`name.ilike.%${q.replace(/[%_,]/g, "")}%,slug.ilike.%${q.replace(/[%_,]/g, "")}%`);
  const [{ data: tenantData }, { data: licenseData }, { data: planData }] = await Promise.all([
    query,
    admin
      .from("licenses")
      .select("tenant_id, plan_id, status, expires_at, created_at")
      .order("created_at", { ascending: false }),
    admin.from("plans").select("id, name"),
  ]);
  const tenants = (tenantData ?? []) as TenantRow[];
  const plans = new Map(((planData ?? []) as PlanRow[]).map((plan) => [plan.id, plan.name]));
  const latestLicense = new Map<string, LicenseRow>();
  for (const license of (licenseData ?? []) as LicenseRow[]) {
    if (!latestLicense.has(license.tenant_id)) latestLicense.set(license.tenant_id, license);
  }

  return (
    <>
      <PageHeader title="Tenant" description="Semua toko di platform. Buka tenant untuk aktivasi lisensi dan pembatasan status." />
      {params.notif ? (
        <div className={`mb-4 rounded border px-3 py-2 text-sm ${params.kind === "success" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900"}`}>
          {params.notif}
        </div>
      ) : null}

      <div className="mb-4 rounded-lg border border-line bg-white p-3">
        <form method="get" className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari nama atau slug…" className="input-base pl-8" />
          </div>
          <button type="submit" className="rounded border border-line bg-paper px-3 text-xs font-medium text-ink hover:bg-paper/70">Cari</button>
        </form>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Toko</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Paket</th>
                <th className="px-4 py-2.5 font-medium">Masa aktif</th>
                <th className="px-4 py-2.5 font-medium">Pesanan publik</th>
                <th className="px-4 py-2.5 font-medium">Dibuat</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tenants.map((tenant) => {
                const license = latestLicense.get(tenant.id);
                const expired = license?.expires_at ? new Date(license.expires_at) < new Date() : false;
                return (
                  <tr key={tenant.id} className="hover:bg-paper/50">
                    <td className="px-4 py-3">
                      <Link href={`/super-admin/tenants/${tenant.id}`} className="font-medium text-ink hover:underline">{tenant.name}</Link>
                      <p className="text-2xs text-muted">/{tenant.slug}</p>
                    </td>
                    <td className="px-4 py-3"><Badge tone={tone(tenant.status)}>{tenant.status}</Badge></td>
                    <td className="px-4 py-3 text-xs text-ink">{license?.plan_id ? plans.get(license.plan_id) ?? "—" : "—"}</td>
                    <td className="px-4 py-3 text-xs">
                      {license?.expires_at ? (
                        <span className={expired ? "text-danger" : "text-ink"}>{formatDate(license.expires_at)}{expired ? " · lewat" : ""}</span>
                      ) : <span className="text-muted">—</span>}
                      {license ? <p className="text-2xs text-muted">{license.status}{expired ? " (kedaluwarsa)" : ""}</p> : null}
                    </td>
                    <td className="px-4 py-3"><Badge tone={tenant.ordering_enabled ? "positive" : "neutral"}>{tenant.ordering_enabled ? "Aktif" : "Nonaktif"}</Badge></td>
                    <td className="px-4 py-3 text-xs text-muted">{formatDate(tenant.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/super-admin/tenants/${tenant.id}`} className="inline-flex items-center gap-1 text-2xs font-medium text-accent hover:underline">Kelola <ArrowRight className="h-3 w-3" /></Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {tenants.length === 0 ? <p className="px-4 py-8 text-center text-xs text-muted">Tidak ada tenant yang cocok.</p> : null}
      </div>
      <p className="mt-3 text-2xs leading-5 text-muted">Menampilkan {tenants.length} tenant{q ? ` untuk “${q}”` : ""}. Masa aktif diambil dari lisensi terbaru; status tenant dapat berbeda.</p>
    </>
  );
}
