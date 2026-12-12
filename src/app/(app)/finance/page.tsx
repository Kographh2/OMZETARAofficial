import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, RotateCcw, Wallet } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { EmptyState } from "@/components/ui/layout";
import { requireTenantAdmin } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";
import type { TenantFinanceEntry } from "@/lib/types";
import { recordFinanceAction, reverseFinanceAction } from "@/app/(app)/finance-actions";

export const metadata: Metadata = { title: "Keuangan" };

function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const context = await requireTenantAdmin();
  const params = await searchParams;
  if (!context.isAdmin) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("tenant_finance_entries")
    .select("*")
    .eq("tenant_id", context.tenant.id)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);

  const entries = (data ?? []) as TenantFinanceEntry[];
  const { data: settlementData } = await supabase
    .from("order_settlements")
    .select("customer_total_idr, platform_fee_idr, tenant_net_idr, payment_status, reversed_at")
    .eq("tenant_id", context.tenant.id);

  const settlements = (settlementData ?? []) as {
    customer_total_idr: number;
    platform_fee_idr: number;
    tenant_net_idr: number;
    payment_status: string;
    reversed_at: string | null;
  }[];
  const settled = settlements.filter((row) => row.payment_status === "paid" && !row.reversed_at);
  const settledGross = settled.reduce((sum, row) => sum + row.customer_total_idr, 0);
  const settledFee = settled.reduce((sum, row) => sum + row.platform_fee_idr, 0);
  const settledNet = settled.reduce((sum, row) => sum + row.tenant_net_idr, 0);
  const refundedCount = settlements.filter((row) => row.reversed_at !== null).length;

  const originals = new Map(entries.map((entry) => [entry.id, entry]));
  const monthStart = `${todayJakarta().slice(0, 7)}-01`;
  let monthIncome = 0;
  let monthExpense = 0;
  let allIncome = 0;
  let allExpense = 0;

  function apply(entry: TenantFinanceEntry, monthOnly: boolean, affectAll: boolean) {
    if (monthOnly && entry.entry_date < monthStart) return;
    if (entry.entry_type === "income") {
      monthIncome += entry.amount_idr;
      if (affectAll) allIncome += entry.amount_idr;
    } else if (entry.entry_type === "expense") {
      monthExpense += entry.amount_idr;
      if (affectAll) allExpense += entry.amount_idr;
    } else if (entry.entry_type === "reversal") {
      const original = entry.reference_id ? originals.get(entry.reference_id) : null;
      const reversesIncome = original?.entry_type === "income";
      if (reversesIncome) {
        monthIncome -= entry.amount_idr;
        if (affectAll) allIncome -= entry.amount_idr;
      } else {
        monthExpense -= entry.amount_idr;
        if (affectAll) allExpense -= entry.amount_idr;
      }
    }
  }

  for (const entry of entries) apply(entry, true, false);
  for (const entry of entries) apply(entry, false, true);

  const monthNet = monthIncome - monthExpense;
  const allNet = allIncome - allExpense;
  const cashIn = monthNet >= 0;

  return (
    <>
      <PageHeader
        title="Keuangan"
        description="Pemasukan dan pengeluaran manual, terpisah dari status pembayaran pesanan."
        actions={
          <Link
            href="/finance/withdrawals"
            className="inline-flex items-center gap-1.5 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"
          >
            <Wallet className="h-3.5 w-3.5" /> Penarikan dana
          </Link>
        }
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">{params.notif}</Alert>
      ) : null}
      {error ? <Alert tone="danger" className="mb-4">Data keuangan gagal dimuat. Terapkan migrasi 0003 dan periksa akses.</Alert> : null}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Pemasukan bulan ini</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{formatIDR(monthIncome)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Pengeluaran bulan ini</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{formatIDR(monthExpense)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Arus kas bulan ini</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${cashIn ? "text-positive" : "text-danger"}`}>{formatIDR(monthNet)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Saldo tercatat</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${allNet >= 0 ? "text-ink" : "text-danger"}`}>{formatIDR(allNet)}</p>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Ringkasan transaksi terbayar"
          description="Pendapatan kotor yang dibayar pelanggan, biaya platform yang dipotong, dan pendapatan bersih toko."
          action={<Badge tone="positive">{settled.length} transaksi</Badge>}
        />
        <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted">Pendapatan kotor</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{formatIDR(settledGross)}</p>
          </div>
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted">Biaya platform</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-danger">{formatIDR(settledFee)}</p>
          </div>
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted">Pendapatan bersih toko</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-positive">{formatIDR(settledNet)}</p>
          </div>
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted">Ter-refund / dibatalkan</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{refundedCount}</p>
          </div>
        </div>
        <p className="px-4 pb-4 text-2xs leading-5 text-muted">
          Biaya platform tidak ditambahkan ke total pembayaran pelanggan. Transaksi yang
          dibatalkan atau di-refund tidak lagi dihitung di ringkasan ini dan pembalikannya
          tercatat di buku kas.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Catat pemasukan" description="Uang masuk di luar pesanan, misalnya penjualan tunai lain." />
          <form action={recordFinanceAction} className="space-y-3 p-4">
            <input type="hidden" name="entryType" value="income" />
            <Field label="Kategori" htmlFor="incomeCategory">
              <input id="incomeCategory" name="category" required maxLength={60} list="finance-categories" className="input-base" placeholder="Pemasukan lain" />
            </Field>
            <Field label="Nominal (Rp)" htmlFor="incomeAmount">
              <input id="incomeAmount" name="amountIdr" type="number" inputMode="numeric" min={1} step={1} required className="input-base" placeholder="0" />
            </Field>
            <Field label="Keterangan" htmlFor="incomeDescription">
              <input id="incomeDescription" name="description" maxLength={240} className="input-base" />
            </Field>
            <SubmitButton variant="secondary" className="w-full" disabled={!context.access.canWrite} pendingLabel="Menyimpan…">
              <ArrowDownLeft className="h-4 w-4" /> Simpan pemasukan
            </SubmitButton>
          </form>
        </Card>

        <Card>
          <CardHeader title="Catat pengeluaran" description="Belanja bahan, operasional, atau biaya lain." />
          <form action={recordFinanceAction} className="space-y-3 p-4">
            <input type="hidden" name="entryType" value="expense" />
            <Field label="Kategori" htmlFor="expenseCategory">
              <input id="expenseCategory" name="category" required maxLength={60} list="finance-categories" className="input-base" placeholder="Operasional" />
            </Field>
            <Field label="Nominal (Rp)" htmlFor="expenseAmount">
              <input id="expenseAmount" name="amountIdr" type="number" inputMode="numeric" min={1} step={1} required className="input-base" placeholder="0" />
            </Field>
            <Field label="Tanggal" htmlFor="expenseDate">
              <input id="expenseDate" name="entryDate" type="date" defaultValue={todayJakarta()} className="input-base" />
            </Field>
            <Field label="Keterangan" htmlFor="expenseDescription">
              <input id="expenseDescription" name="description" maxLength={240} className="input-base" />
            </Field>
            <SubmitButton variant="secondary" className="w-full" disabled={!context.access.canWrite} pendingLabel="Menyimpan…">
              <ArrowUpRight className="h-4 w-4" /> Simpan pengeluaran
            </SubmitButton>
          </form>
        </Card>
      </div>

      <datalist id="finance-categories">
        <option value="Penjualan tunai" />
        <option value="Pemasukan lain" />
        <option value="Bahan baku" />
        <option value="Gaji" />
        <option value="Sewa" />
        <option value="Listrik & air" />
        <option value="Operasional" />
        <option value="Pajak" />
      </datalist>

      <Card className="mt-4">
        <CardHeader
          title="Buku kas"
          description={`${entries.length} entri terakhir · koreksi tidak menghapus riwayat`}
          action={<Badge tone={allNet >= 0 ? "positive" : "warning"}>{formatIDR(allNet)}</Badge>}
        />
        {entries.length === 0 ? (
          <EmptyState icon={<Wallet className="h-6 w-6" />} title="Belum ada catatan" description="Mulai dari pemasukan atau pengeluaran pertama." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                  <th className="px-4 py-2 font-medium">Tanggal</th>
                  <th className="px-4 py-2 font-medium">Jenis</th>
                  <th className="px-4 py-2 font-medium">Kategori</th>
                  <th className="px-4 py-2 font-medium">Keterangan</th>
                  <th className="px-4 py-2 text-right font-medium">Nominal</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => {
                  const original = entry.reference_id ? originals.get(entry.reference_id) : null;
                  const reversalOfIncome = entry.entry_type === "reversal" && original?.entry_type === "income";
                  const label =
                    entry.entry_type === "income"
                      ? "Pemasukan"
                      : entry.entry_type === "expense"
                        ? "Pengeluaran"
                        : "Koreksi";
                  return (
                    <tr key={entry.id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">{formatDate(entry.entry_date)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={entry.entry_type === "income" ? "positive" : entry.entry_type === "expense" ? "warning" : "info"}>{label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-ink">{entry.category}</td>
                      <td className="max-w-[220px] px-4 py-3 text-xs text-muted">{entry.description || "—"}</td>
                      <td className={`whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums ${entry.entry_type === "income" || reversalOfIncome ? "text-positive" : entry.entry_type === "expense" ? "text-danger" : "text-muted"}`}>
                        {entry.entry_type === "reversal" ? (reversalOfIncome ? "−" : "+") : entry.entry_type === "expense" ? "−" : "+"}
                        {formatIDR(entry.amount_idr)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {entry.entry_type !== "reversal" ? (
                          <details className="relative text-left">
                            <summary className="cursor-pointer list-none text-2xs text-muted hover:text-ink">Koreksi</summary>
                            <form action={reverseFinanceAction} className="absolute right-0 z-10 mt-1 w-56 space-y-2 rounded border border-line bg-white p-2 shadow-sm">
                              <input type="hidden" name="entryId" value={entry.id} />
                              <label className="block text-2xs text-muted">
                                Alasan koreksi
                                <input name="reason" required minLength={3} maxLength={200} className="mt-1 w-full rounded border border-line px-2 py-1 text-xs text-ink" />
                              </label>
                              <SubmitButton size="sm" variant="secondary" disabled={!context.access.canWrite} pendingLabel="…">
                                <RotateCcw className="h-3 w-3" /> Simpan koreksi
                              </SubmitButton>
                            </form>
                          </details>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-2xs leading-5 text-muted">
        Buku kas manual bukan pengganti rekonsiliasi bank. Status pembayaran pesanan tetap berasal dari verifikasi pembayaran, bukan dari catatan ini.
      </p>
    </>
  );
}
