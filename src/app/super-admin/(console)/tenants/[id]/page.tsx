import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, ShieldAlert, UserRound } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { publicOrderUrl } from "@/lib/config";
import { formatDate, formatDateTime, formatIDR } from "@/lib/utils";
import { LicenseActivationForm } from "@/app/super-admin/(console)/tenants/[id]/license-activation-form";
import { updateTenantStatusAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Detail tenant" };

interface PromotionOption {
  id: string;
  code: string;
  name: string;
  bonus_days: number;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  redemption_count: number;
}

function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function statusTone(status: string): "positive" | "warning" | "danger" | "neutral" {
  if (status === "active") return "positive";
  if (status === "suspended" || status === "blocked") return "danger";
  if (status === "read_only" || status === "grace_period" || status === "past_due") return "warning";
  return "neutral";
}

export default async function TenantDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;
  const query = await searchParams;
  const admin = createAdminClient();
  const { data: tenant } = await admin.from("tenants").select("*").eq("id", id).maybeSingle();
  if (!tenant) notFound();

  const [
    { data: settings },
    { data: licenses },
    { data: plans },
    { data: promotions },
    { data: platform },
    { data: memberships },
    { data: paidOrders },
    { count: orderCount },
  ] = await Promise.all([
    admin.from("tenant_settings").select("*").eq("tenant_id", id).maybeSingle(),
    admin.from("licenses").select("*").eq("tenant_id", id).order("created_at", { ascending: false }),
    admin.from("plans").select("id, name, price_idr, duration_days, is_active").eq("is_active", true).order("sort_order"),
    admin
      .from("promotions")
      .select("id, code, name, bonus_days, starts_at, ends_at, is_active, max_redemptions, redemption_count")
      .eq("is_active", true)
      .order("bonus_days", { ascending: false }),
    admin.from("platform_settings").select("bonus_enabled, bonus_days, grace_days").eq("id", 1).maybeSingle(),
    admin.from("tenant_memberships").select("role, is_active, user_id").eq("tenant_id", id),
    admin.from("orders").select("total_idr, platform_fee_idr").eq("tenant_id", id).not("paid_at", "is", null),
    admin.from("orders").select("id", { count: "exact", head: true }).eq("tenant_id", id),
  ]);

  const planNames = new Map(
    ((plans ?? []) as { id: string; name: string }[]).map((plan) => [plan.id, plan.name]),
  );
  const licenseRows = licenses ?? [];
  const latest = licenseRows[0];
  const bonusUsed = licenseRows.some((license) => Number(license.bonus_days ?? 0) > 0);
  const now = Date.now();
  const eligiblePromotions = ((promotions ?? []) as PromotionOption[]).filter(
    (promotion) =>
      new Date(promotion.starts_at).getTime() <= now &&
      (!promotion.ends_at || new Date(promotion.ends_at).getTime() >= now) &&
      (promotion.max_redemptions === null || promotion.redemption_count < promotion.max_redemptions),
  );
  const paidTotal = (paidOrders ?? []).reduce(
    (sum, order) => sum + Math.max(0, Number(order.total_idr) - Number(order.platform_fee_idr ?? 0)),
    0,
  );
  const memberRows = memberships ?? [];
  const adminMembers = memberRows.filter((member) => member.role === "tenant_admin" && member.is_active);
  const { data: adminProfiles } = adminMembers.length
    ? await admin.from("profiles").select("id, display_name, email").in("id", adminMembers.map((member) => member.user_id))
    : { data: [] as { id: string; display_name: string | null; email: string | null }[] };

  const path = `/super-admin/tenants/${id}`;
  return (
    <>
      <PageHeader
        title={tenant.name}
        description={`/${tenant.slug} · dibuat ${formatDate(tenant.created_at)}`}
        actions={
          <>
            <Link href="/super-admin/tenants" className="inline-flex items-center gap-1 rounded border border-line bg-white px-2.5 py-1.5 text-xs text-ink hover:bg-paper"><ArrowLeft className="h-3.5 w-3.5" /> Kembali</Link>
            <a href={publicOrderUrl(tenant.slug)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-line bg-white px-2.5 py-1.5 text-xs text-ink hover:bg-paper"><ExternalLink className="h-3.5 w-3.5" /> Toko</a>
          </>
        }
      />
      {query.notif ? (
        <Alert tone={query.kind === "success" ? "success" : "danger"} className="mb-4">{query.notif}</Alert>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Status tenant</p>
          <div className="mt-1"><Badge tone={statusTone(tenant.status)}>{tenant.status}</Badge></div>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Pesanan</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{orderCount ?? 0}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Penjualan toko lunas</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{formatIDR(paidTotal)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Anggota</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{memberRows.filter((member) => member.is_active).length}</p>
          <p className="text-2xs text-muted">{adminMembers.length} admin</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Informasi toko" />
            <dl className="grid gap-x-6 gap-y-2 p-4 text-xs sm:grid-cols-2">
              <div><dt className="text-muted">Nama</dt><dd className="font-medium text-ink">{tenant.name}</dd></div>
              <div><dt className="text-muted">Slug</dt><dd className="font-medium text-ink">/{tenant.slug}</dd></div>
              <div><dt className="text-muted">Pesanan publik</dt><dd className="text-ink">{tenant.ordering_enabled ? "Aktif" : "Nonaktif"}</dd></div>
              <div><dt className="text-muted">Pajak / service</dt><dd className="text-ink">1% tetap / {Number(settings?.service_charge_percent ?? 0)}%</dd></div>
              <div><dt className="text-muted">Dibuat</dt><dd className="text-ink">{formatDateTime(tenant.created_at)}</dd></div>
              <div><dt className="text-muted">ID</dt><dd className="break-all font-mono text-2xs text-muted">{tenant.id}</dd></div>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Riwayat lisensi" description="Aktivasi manual dicatat sebagai sumber pembayaran manual." />
            {licenseRows.length === 0 ? (
              <p className="px-4 py-5 text-xs text-muted">Belum ada lisensi.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                      <th className="px-4 py-2 font-medium">Mulai</th>
                      <th className="px-4 py-2 font-medium">Berakhir</th>
                      <th className="px-4 py-2 font-medium">Paket</th>
                      <th className="px-4 py-2 font-medium">Sumber</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 text-right font-medium">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {licenseRows.map((license) => (
                      <tr key={license.id}>
                        <td className="px-4 py-2.5 text-xs text-muted">{formatDate(license.starts_at)}</td>
                        <td className="px-4 py-2.5 text-xs text-ink">{license.expires_at ? formatDate(license.expires_at) : "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-ink">{license.plan_id ? planNames.get(license.plan_id) ?? "Paket" : "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-ink">{license.promotion_code || license.source}</td>
                        <td className="px-4 py-2.5"><Badge tone={license.status === "active" ? "positive" : license.status === "trial" ? "info" : "warning"}>{license.status}</Badge></td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums text-ink">{formatIDR(license.amount_idr ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Admin toko" />
            <div className="divide-y divide-line">
              {((adminProfiles ?? []) as { id: string; display_name: string | null; email: string | null }[]).map((profile) => (
                <div key={profile.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <span className="flex items-center gap-1.5 text-ink"><UserRound className="h-3.5 w-3.5 text-muted" /> {profile.display_name || "Tanpa nama"}</span>
                  <span className="truncate text-muted">{profile.email || "—"}</span>
                </div>
              ))}
              {adminMembers.length === 0 ? <p className="px-4 py-4 text-xs text-danger">Tidak ada admin aktif. Tenant tidak dapat dikelola pemiliknya.</p> : null}
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Aktivasi lisensi" description="Setelah pembayaran manual diverifikasi." />
            <div className="p-4">
              <LicenseActivationForm
                tenantId={id}
                plans={(plans ?? []).map((plan) => ({
                  id: plan.id,
                  name: plan.name,
                  price_idr: Number(plan.price_idr),
                  duration_days: plan.duration_days,
                }))}
                today={todayJakarta()}
                bonusEnabled={Boolean(platform?.bonus_enabled)}
                bonusDays={Number(platform?.bonus_days ?? 0)}
                bonusUsed={bonusUsed}
                promotions={eligiblePromotions.map((promotion) => ({
                  id: promotion.id,
                  code: promotion.code,
                  name: promotion.name,
                  bonus_days: promotion.bonus_days,
                }))}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Status akses" />
            <div className="space-y-3 p-4">
              <p className="text-xs leading-5 text-muted">
                Masa tenggang {Number(platform?.grace_days ?? 7)} hari. Suspend/block memblokir akses; read-only hanya mengizinkan baca.
              </p>
              <form action={updateTenantStatusAction} className="space-y-2">
                <input type="hidden" name="tenantId" value={id} />
                <input type="hidden" name="returnTo" value={path} />
                <Field label="Tindakan" htmlFor="action">
                  <select id="action" name="action" defaultValue="suspend" className="input-base">
                    <option value="suspend">Suspend</option>
                    <option value="read_only">Read-only</option>
                    <option value="block">Block</option>
                    <option value="reactivate">Aktifkan kembali</option>
                  </select>
                </Field>
                <Field label="Alasan" htmlFor="reason">
                  <input id="reason" name="reason" required minLength={5} maxLength={300} className="input-base" placeholder="Alasan audit..." />
                </Field>
                <SubmitButton variant="secondary" className="w-full" confirmMessage="Ubah status akses tenant ini?" pendingLabel="Menyimpan…">
                  <ShieldAlert className="h-4 w-4" /> Ubah status
                </SubmitButton>
              </form>
            </div>
          </Card>

          <div className="rounded border border-line bg-white p-4 text-2xs leading-5 text-muted">
            <p className="text-xs font-medium text-ink">Catatan kepatuhan</p>
            <p className="mt-1">Jangan mengaktifkan lisensi tanpa bukti pembayaran. Aktivasi tercatat di audit log dan kas platform hanya jika nominal &gt; 0.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
