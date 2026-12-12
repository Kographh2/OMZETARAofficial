import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Lisensi" };

interface LicenseRow {
  id: string;
  tenant_id: string;
  plan_id: string | null;
  status: string;
  source: string;
  starts_at: string;
  expires_at: string | null;
  amount_idr: number;
  created_at: string;
}
interface TenantRow {
  id: string;
  name: string;
  slug: string;
}
interface PlanRow {
  id: string;
  name: string;
}

export default async function LicensesPage() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const [{ data: licenseData }, { data: tenantData }, { data: planData }] = await Promise.all([
    admin.from("licenses").select("*").order("created_at", { ascending: false }).limit(500),
    admin.from("tenants").select("id, name, slug"),
    admin.from("plans").select("id, name"),
  ]);
  const licenses = (licenseData ?? []) as LicenseRow[];
  const tenants = new Map(((tenantData ?? []) as TenantRow[]).map((tenant) => [tenant.id, tenant]));
  const plans = new Map(((planData ?? []) as PlanRow[]).map((plan) => [plan.id, plan.name]));
  const now = Date.now();
  const active = licenses.filter((license) => ["active", "trial"].includes(license.status) && (!license.expires_at || new Date(license.expires_at).getTime() > now));
  const expired = licenses.filter((license) => license.expires_at && new Date(license.expires_at).getTime() <= now);
  const income = licenses.reduce((sum, license) => sum + Number(license.amount_idr ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Lisensi"
        description="Riwayat aktivasi dan status masa aktif tenant. Aktivasi baru dilakukan dari detail tenant."
        actions={<Badge tone="positive">{active.length} aktif</Badge>}
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Lisensi aktif</p><p className="mt-1 text-lg font-semibold text-ink">{active.length}</p></div>
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Kedaluwarsa</p><p className="mt-1 text-lg font-semibold text-ink">{expired.length}</p></div>
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Nilai aktivasi</p><p className="mt-1 text-lg font-semibold text-ink">{formatIDR(income)}</p></div>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Tenant</th>
                <th className="px-4 py-2.5 font-medium">Paket</th>
                <th className="px-4 py-2.5 font-medium">Mulai</th>
                <th className="px-4 py-2.5 font-medium">Berakhir</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Sumber</th>
                <th className="px-4 py-2.5 text-right font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {licenses.map((license) => {
                const tenant = tenants.get(license.tenant_id);
                const isExpired = license.expires_at ? new Date(license.expires_at).getTime() <= now : false;
                return (
                  <tr key={license.id}>
                    <td className="px-4 py-2.5 text-xs"><Link href={`/super-admin/tenants/${license.tenant_id}`} className="font-medium text-ink hover:underline">{tenant?.name ?? "Tenant"}</Link></td>
                    <td className="px-4 py-2.5 text-xs text-muted">{license.plan_id ? plans.get(license.plan_id) ?? "—" : "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-muted">{formatDate(license.starts_at)}</td>
                    <td className={`px-4 py-2.5 text-xs ${isExpired ? "text-danger" : "text-ink"}`}>{license.expires_at ? formatDate(license.expires_at) : "—"}</td>
                    <td className="px-4 py-2.5"><Badge tone={isExpired ? "danger" : license.status === "active" ? "positive" : "warning"}>{isExpired ? "expired" : license.status}</Badge></td>
                    <td className="px-4 py-2.5 text-2xs text-muted">{license.source}</td>
                    <td className="px-4 py-2.5 text-right text-xs tabular-nums text-ink">{formatIDR(license.amount_idr ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {licenses.length === 0 ? <p className="px-4 py-8 text-center text-xs text-muted">Belum ada lisensi.</p> : null}
      </div>
      <p className="mt-3 text-2xs leading-5 text-muted">Nilai adalah nominal aktivasi yang dicatat admin, bukan konfirmasi settlement penyedia pembayaran.</p>
    </>
  );
}
