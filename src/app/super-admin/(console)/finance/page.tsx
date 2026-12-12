import type { Metadata } from "next";
import { ArrowUpRight, Wallet } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";
import { recordPlatformExpenseAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Keuangan platform" };

export default async function PlatformFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_finance_entries")
    .select("*")
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  const entries = data ?? [];
  const income = entries.filter((entry) => entry.entry_type === "income").reduce((sum, entry) => sum + Number(entry.amount_idr), 0);
  const expense = entries.filter((entry) => entry.entry_type === "expense").reduce((sum, entry) => sum + Number(entry.amount_idr), 0);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  return (
    <>
      <PageHeader title="Keuangan platform" description="Pemasukan lisensi dan biaya pesanan otomatis, serta pengeluaran operasional platform." />
      {params.notif ? <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">{params.notif}</Alert> : null}

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Pemasukan</p><p className="mt-1 text-lg font-semibold text-ink">{formatIDR(income)}</p></div>
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Pengeluaran</p><p className="mt-1 text-lg font-semibold text-ink">{formatIDR(expense)}</p></div>
        <div className="rounded-lg border border-line bg-white p-3"><p className="text-2xs uppercase tracking-wider text-muted">Saldo</p><p className={`mt-1 text-lg font-semibold ${income - expense >= 0 ? "text-ink" : "text-danger"}`}>{formatIDR(income - expense)}</p></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Buku kas platform" description={`${entries.length} entri terbaru`} action={<Wallet className="h-4 w-4 text-muted" />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                  <th className="px-4 py-2 font-medium">Tanggal</th>
                  <th className="px-4 py-2 font-medium">Jenis</th>
                  <th className="px-4 py-2 font-medium">Kategori</th>
                  <th className="px-4 py-2 font-medium">Keterangan</th>
                  <th className="px-4 py-2 text-right font-medium">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 text-xs text-muted">{formatDate(entry.entry_date ?? entry.created_at)}</td>
                    <td className="px-4 py-2.5"><Badge tone={entry.entry_type === "income" ? "positive" : "warning"}>{entry.entry_type}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-ink">{entry.category === "order_fee" ? "Biaya pesanan" : entry.category === "license" ? "Lisensi" : entry.category}</td>
                    <td className="max-w-[240px] px-4 py-2.5 text-xs text-muted">{entry.description || "—"}</td>
                    <td className={`px-4 py-2.5 text-right text-xs font-medium tabular-nums ${entry.entry_type === "income" ? "text-positive" : "text-danger"}`}>{entry.entry_type === "income" ? "+" : "−"}{formatIDR(entry.amount_idr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entries.length === 0 ? <p className="px-4 py-8 text-center text-xs text-muted">Belum ada entri kas.</p> : null}
          </div>
        </Card>

        <aside>
          <Card>
            <CardHeader title="Catat pengeluaran" description="Biaya server, domain, iklan, atau operasional platform." />
            <form action={recordPlatformExpenseAction} className="space-y-3 p-4">
              <Field label="Kategori" htmlFor="category">
                <input id="category" name="category" required maxLength={60} className="input-base" placeholder="Infrastruktur" />
              </Field>
              <Field label="Nominal (Rp)" htmlFor="amountIdr">
                <input id="amountIdr" name="amountIdr" type="number" min={1} step={1} required className="input-base" />
              </Field>
              <Field label="Keterangan" htmlFor="description">
                <input id="description" name="description" maxLength={240} className="input-base" />
              </Field>
              <SubmitButton variant="secondary" className="w-full" pendingLabel="Menyimpan…"><ArrowUpRight className="h-4 w-4" /> Simpan pengeluaran</SubmitButton>
              <p className="text-2xs leading-5 text-muted">Tanggal mengikuti Asia/Jakarta. Pemasukan lisensi dan biaya pesanan dicatat otomatis oleh RPC terkait.</p>
            </form>
          </Card>
          <p className="mt-3 text-2xs leading-5 text-muted">Catatan hari ini: {today}. Biaya pesanan dicatat sebagai tagihan platform; tidak ada penarikan atau settlement otomatis.</p>
        </aside>
      </div>
    </>
  );
}
