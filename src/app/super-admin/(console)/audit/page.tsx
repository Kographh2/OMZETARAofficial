import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };

interface AuditRow {
  id: string;
  actor_user_id: string | null;
  tenant_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  reason: string | null;
  metadata_redacted: Record<string, unknown>;
  created_at: string;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const admin = createAdminClient();
  let query = admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
  if (q) query = query.or(`action.ilike.%${q.replace(/[%_,]/g, "")}%,target_type.ilike.%${q.replace(/[%_,]/g, "")}%`);
  const [{ data }, { data: tenantData }, { data: profileData }] = await Promise.all([
    query,
    admin.from("tenants").select("id, name"),
    admin.from("profiles").select("id, display_name, email"),
  ]);
  const tenants = new Map((tenantData ?? []).map((tenant) => [tenant.id, tenant.name]));
  const profiles = new Map(
    (profileData ?? []).map((profile) => [profile.id, profile.display_name || profile.email || "Pengguna"]),
  );
  const logs = (data ?? []) as AuditRow[];

  return (
    <>
      <PageHeader title="Audit log" description="Jejak aksi sensitif platform dan tenant. Metadata tidak boleh memuat rahasia." />
      <div className="mb-4 rounded-lg border border-line bg-white p-3">
        <form method="get" className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari aksi atau tipe target…" className="input-base pl-8" />
          </div>
          <button type="submit" className="rounded border border-line bg-paper px-3 text-xs font-medium text-ink hover:bg-paper/70">Cari</button>
        </form>
      </div>
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Waktu</th>
                <th className="px-4 py-2.5 font-medium">Aksi</th>
                <th className="px-4 py-2.5 font-medium">Aktor</th>
                <th className="px-4 py-2.5 font-medium">Tenant</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((log) => (
                <tr key={log.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2.5 text-2xs text-muted">{formatDateTime(log.created_at)}</td>
                  <td className="px-4 py-2.5 text-xs font-medium text-ink">{log.action}</td>
                  <td className="px-4 py-2.5 text-xs text-muted">{log.actor_user_id ? profiles.get(log.actor_user_id) ?? "—" : "Sistem"}</td>
                  <td className="px-4 py-2.5 text-xs text-muted">
                    {log.tenant_id ? <Link href={`/super-admin/tenants/${log.tenant_id}`} className="hover:underline">{tenants.get(log.tenant_id) ?? log.tenant_id.slice(0, 8)}</Link> : "Platform"}
                  </td>
                  <td className="px-4 py-2.5 text-2xs text-muted">{log.target_type ?? "—"}{log.target_id ? ` · ${log.target_id.slice(0, 8)}` : ""}</td>
                  <td className="max-w-[260px] px-4 py-2.5 text-2xs text-muted">
                    {log.reason ? <p className="mb-0.5 text-ink">{log.reason}</p> : null}
                    {log.metadata_redacted && Object.keys(log.metadata_redacted).length ? (
                      <details>
                        <summary className="cursor-pointer text-accent">Metadata</summary>
                        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-paper p-1.5 text-[10px] leading-4">{JSON.stringify(log.metadata_redacted, null, 2)}</pre>
                      </details>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {logs.length === 0 ? <p className="px-4 py-8 text-center text-xs text-muted">Belum ada audit log{q ? " yang cocok" : ""}.</p> : null}
      </div>
      <p className="mt-3 text-2xs leading-5 text-muted">Menampilkan maksimal 200 entri terbaru. Audit log tidak dapat diedit dari antarmuka.</p>
    </>
  );
}
