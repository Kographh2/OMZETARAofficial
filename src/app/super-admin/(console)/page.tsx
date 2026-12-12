import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, CalendarClock, CreditCard, ReceiptText, ShieldAlert, TrendingUp, Users } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Ringkasan platform" };

function jakartaTodayStart(): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(`${today}T00:00:00+07:00`).toISOString();
}

export default async function PlatformDashboardPage() {
  const admin = createAdminClient();
  const now = new Date();
  const todayIso = jakartaTodayStart();
  const monthStart = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(now)}-01T00:00:00+07:00`).toISOString();
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString();

  const [
    tenantsResult,
    licensesResult,
    plansResult,
    ordersTodayResult,
    financeResult,
    recentTenantsResult,
  ] = await Promise.all([
    admin.from("tenants").select("id, name, slug, status, created_at").order("created_at", { ascending: false }),
    admin.from("licenses").select("id, tenant_id, plan_id, status, expires_at, amount_idr, created_at").order("created_at", { ascending: false }),
    admin.from("plans").select("id, code, name, price_idr, is_active"),
    admin.from("orders").select("total_idr, platform_fee_idr").gte("paid_at", todayIso),
    admin.from("platform_finance_entries").select("entry_type, amount_idr, entry_date").gte("entry_date", monthStart.slice(0, 10)),
    admin.from("tenants").select("id, name, slug, status, created_at").order("created_at", { ascending: false }).limit(6),
  ]);

  const tenants = tenantsResult.data ?? [];
  const licenses = licensesResult.data ?? [];
  const plans = new Map((plansResult.data ?? []).map((plan) => [plan.id, plan]));
  const ordersToday = ordersTodayResult.data ?? [];
  const finance = financeResult.data ?? [];
  const recentTenants = recentTenantsResult.data ?? [];

  const activeTenants = tenants.filter((tenant) => tenant.status === "active").length;
  const suspended = tenants.filter((tenant) => ["suspended", "blocked"].includes(tenant.status)).length;
  const activeLicenses = licenses.filter(
    (license) =>
      ["active", "trial"].includes(license.status) &&
      (!license.expires_at || new Date(license.expires_at) > now),
  );
  const expiring = activeLicenses
    .filter((license) => license.expires_at && license.expires_at <= in30)
    .sort((a, b) => (a.expires_at ?? "").localeCompare(b.expires_at ?? ""));
  const tenantsById = new Map(tenants.map((tenant) => [tenant.id, tenant]));
  const todaySales = ordersToday.reduce(
    (sum, order) => sum + Math.max(0, Number(order.total_idr) - Number(order.platform_fee_idr ?? 0)),
    0,
  );
  const monthIncome = finance
    .filter((entry) => entry.entry_type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount_idr), 0);
  const monthExpense = finance
    .filter((entry) => entry.entry_type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount_idr), 0);

  const cards = [
    { label: "Tenant", value: tenants.length, detail: `${activeTenants} aktif · ${suspended} dibatasi`, icon: Building2, href: "/super-admin/tenants" },
    { label: "Lisensi aktif", value: activeLicenses.length, detail: `${expiring.length} habis ≤30 hari`, icon: CreditCard, href: "/super-admin/licenses" },
    { label: "Penjualan tenant hari ini", value: formatIDR(todaySales), detail: `${ordersToday.length} pesanan lunas`, icon: TrendingUp, href: "/super-admin/tenants" },
    { label: "Kas platform bulan ini", value: formatIDR(monthIncome - monthExpense), detail: `${formatIDR(monthIncome)} masuk · ${formatIDR(monthExpense)} keluar`, icon: ReceiptText, href: "/super-admin/finance" },
  ];

  return (
    <>
      <PageHeader
        title="Ringkasan platform"
        description="Pantau tenant, lisensi, dan kas platform. Semua aksi sensitif memerlukan MFA."
        actions={<Badge tone="neutral">{new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(now)}</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group rounded-lg border border-line bg-white p-4 transition-colors hover:border-ink/30">
              <div className="flex items-start justify-between gap-2">
                <p className="text-2xs uppercase tracking-wider text-muted">{card.label}</p>
                <Icon className="h-4 w-4 text-muted group-hover:text-ink" />
              </div>
              <p className="mt-2 text-xl font-semibold tabular-nums text-ink">{card.value}</p>
              <p className="mt-1 text-2xs text-muted">{card.detail}</p>
            </Link>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink"><CalendarClock className="h-4 w-4" /> Lisensi segera berakhir</h2>
            <Link href="/super-admin/licenses" className="text-2xs font-medium text-accent hover:underline">Semua</Link>
          </div>
          {expiring.length === 0 ? (
            <p className="px-4 py-6 text-xs text-muted">Tidak ada lisensi yang berakhir dalam 30 hari.</p>
          ) : (
            <div className="divide-y divide-line">
              {expiring.slice(0, 6).map((license) => {
                const tenant = tenantsById.get(license.tenant_id);
                const plan = license.plan_id ? plans.get(license.plan_id) : null;
                return (
                  <Link key={license.id} href={`/super-admin/tenants/${license.tenant_id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-paper">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-ink">{tenant?.name ?? "Tenant"}</p>
                      <p className="text-2xs text-muted">{plan?.name ?? "Paket"} · {license.expires_at ? formatDate(license.expires_at) : "—"}</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Users className="h-4 w-4" /> Tenant terbaru</h2>
            <Link href="/super-admin/tenants" className="text-2xs font-medium text-accent hover:underline">Semua</Link>
          </div>
          <div className="divide-y divide-line">
            {recentTenants.map((tenant) => (
              <Link key={tenant.id} href={`/super-admin/tenants/${tenant.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-paper">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink">{tenant.name}</p>
                  <p className="text-2xs text-muted">/{tenant.slug} · {formatDate(tenant.created_at)}</p>
                </div>
                <Badge tone={tenant.status === "active" ? "positive" : tenant.status === "suspended" || tenant.status === "blocked" ? "danger" : "warning"}>{tenant.status}</Badge>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {suspended > 0 ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{suspended} tenant dalam status dibatasi. Periksa alasan dan tagihan sebelum mengaktifkan kembali.</p>
        </div>
      ) : null}

      <div className="mt-4 rounded-lg border border-line bg-white p-4 text-2xs leading-5 text-muted">
        <p className="text-xs font-medium text-ink">Batas produk</p>
        <p className="mt-1">
          Aktivasi lisensi adalah aksi manual setelah pembayaran diverifikasi. Platform tidak memiliki data rekening
          provider palsu dan tidak menandai pembayaran tenant secara otomatis dari halaman ini.
        </p>
      </div>
    </>
  );
}
