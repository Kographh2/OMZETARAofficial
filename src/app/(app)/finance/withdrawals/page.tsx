import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Banknote, Clock, Wallet } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { createAdminClient } from "@/lib/supabase/server";
import { requireTenantAdmin } from "@/lib/tenant";
import type { Withdrawal, WithdrawalStatus } from "@/lib/types";
import { formatDate, formatDateTime, formatIDR } from "@/lib/utils";
import { requestWithdrawalAction } from "@/app/(app)/withdrawal-actions";

export const metadata: Metadata = { title: "Penarikan dana" };

const STATUS_LABELS: Record<WithdrawalStatus, string> = {
  requested: "Diajukan",
  approved: "Disetujui",
  processing: "Sedang ditransfer",
  paid: "Transfer berhasil",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const STATUS_TONES: Record<WithdrawalStatus, "warning" | "info" | "accent" | "positive" | "danger" | "neutral"> = {
  requested: "warning",
  approved: "info",
  processing: "accent",
  paid: "positive",
  rejected: "danger",
  cancelled: "neutral",
};


export default async function WithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const context = await requireTenantAdmin();
  const params = await searchParams;
  if (!context.isAdmin) return null;

  const admin = createAdminClient();
  const [{ data: balanceData }, { data: withdrawalData, error }] = await Promise.all([
    admin.rpc("withdrawal_totals", { t: context.tenant.id, a: context.user.id }),
    admin
      .from("withdrawals")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .order("requested_at", { ascending: false })
      .limit(100),
  ]);

  if (!balanceData) return <p role="alert">Saldo belum bisa diperiksa. Muat ulang sebelum mengajukan pencairan.</p>;
  const balance = Number(balanceData.balance);
  const withdrawals = (withdrawalData ?? []) as Withdrawal[];
  const reserved = Number(balanceData.reserved);
  const available = Math.max(0, balance - reserved);
  const canRequest = context.access.canWrite && available >= 50_000;
  const idempotencyKey = crypto.randomUUID();

  return (
    <>
      <PageHeader
        title="Penarikan dana"
        description="Hanya QRIS dan VA terverifikasi yang diterima akun utama, setelah biaya dan penarikan sebelumnya. Tunai, pemasukan manual dan dana yang masuk langsung ke rekening merchant tidak dihitung. Minimum Rp50.000, target H+1 hari kerja. Saldo dicadangkan sejak pengajuan hingga selesai atau ditolak."
        actions={
          <Link
            href="/finance"
            className="inline-flex items-center gap-1.5 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke keuangan
          </Link>
        }
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">
          {params.notif}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="danger" className="mb-4">
          Data penarikan gagal dimuat. Terapkan migrasi 0011 dan periksa akses.
        </Alert>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Saldo digital bersih</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{formatIDR(balance)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Sedang diproses</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-warning">{formatIDR(reserved)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Dapat diajukan</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-positive">{formatIDR(available)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Minimum</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{formatIDR(50_000)}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader
            title="Riwayat pengajuan"
            description={`${withdrawals.length} pengajuan terakhir`}
            action={<Badge tone={reserved > 0 ? "warning" : "neutral"}>{formatIDR(reserved)} diproses</Badge>}
          />
          {withdrawals.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="Belum ada penarikan"
              description="Ajukan penarikan pertama bila saldo digital sudah mencukupi."
            />
          ) : (
            <ul className="divide-y divide-line">
              {withdrawals.map((withdrawal) => (
                <li key={withdrawal.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={STATUS_TONES[withdrawal.status]}>{STATUS_LABELS[withdrawal.status]}</Badge>
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatIDR(withdrawal.amount_idr)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink">
                        {withdrawal.bank_name} · {withdrawal.bank_account_number} · {withdrawal.bank_account_holder}
                      </p>
                      <p className="mt-1 text-2xs text-muted">
                        Diajukan {formatDateTime(withdrawal.requested_at)} · target {formatDate(withdrawal.due_date)}
                        {withdrawal.paid_at ? ` · dibayar ${formatDateTime(withdrawal.paid_at)}` : ""}
                      </p>
                      {withdrawal.proof_available && <a className="text-xs font-semibold text-accent underline" target="_blank" rel="noopener noreferrer" href={`/api/withdrawals/${withdrawal.id}/receipt`}>Lihat bukti transfer</a>}
                      {withdrawal.payout_reference ? (
                        <p className="mt-0.5 text-2xs text-muted">Referensi: {withdrawal.payout_reference}</p>
                      ) : null}
                      {withdrawal.review_note ? (
                        <p className="mt-1 rounded border border-line bg-paper px-2 py-1 text-2xs text-muted">
                          Catatan: {withdrawal.review_note}
                        </p>
                      ) : null}
                    </div>
                    <span className="inline-flex items-center gap-1 text-2xs text-muted">
                      <Clock className="h-3 w-3" /> H+1 hari kerja
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <aside>
          <Card>
            <CardHeader
              title="Ajukan penarikan"
              description="Dana dikirim manual oleh admin platform setelah ditinjau."
            />
            <form action={requestWithdrawalAction} className="space-y-3 p-4">
              <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
              <Field
                label="Nominal (Rp)"
                htmlFor="amountIdr"
                help={`Dapat diajukan: ${formatIDR(available)}. Minimum Rp50.000.`}
              >
                <input
                  id="amountIdr"
                  name="amountIdr"
                  type="number"
                  inputMode="numeric"
                  min={50_000}
                  max={Math.max(50_000, available)}
                  step={1}
                  required
                  className="input-base"
                  placeholder="50000"
                />
              </Field>
              <Field label="Bank / e-wallet" htmlFor="bankName">
                <input
                  id="bankName"
                  name="bankName"
                  required
                  minLength={2}
                  maxLength={60}
                  defaultValue={context.settings?.bank_name ?? ""}
                  className="input-base"
                  placeholder="BCA, Mandiri, DANA…"
                />
              </Field>
              <Field label="Nomor rekening" htmlFor="accountNumber" help="Hanya angka, 4-32 digit.">
                <input
                  id="accountNumber"
                  name="accountNumber"
                  required
                  minLength={4}
                  maxLength={32}
                  inputMode="numeric"
                  pattern="[0-9]{4,32}"
                  defaultValue={context.settings?.bank_account_number ?? ""}
                  className="input-base font-mono"
                  placeholder="1234567890"
                />
              </Field>
              <Field label="Nama pemilik rekening" htmlFor="accountHolder">
                <input
                  id="accountHolder"
                  name="accountHolder"
                  required
                  minLength={2}
                  maxLength={80}
                  defaultValue={context.settings?.bank_account_name ?? ""}
                  className="input-base"
                  placeholder="Sesuai rekening"
                />
              </Field>
              <SubmitButton className="w-full" disabled={!canRequest} pendingLabel="Mengirim…">
                <Banknote className="h-4 w-4" /> Ajukan penarikan
              </SubmitButton>
              {!context.access.canWrite ? (
                <p className="text-2xs text-warning">Toko dalam mode terbatas. Penarikan tidak dapat diajukan.</p>
              ) : available < 50_000 ? (
                <p className="text-2xs text-muted">Saldo yang dapat diajukan belum mencapai minimum Rp50.000.</p>
              ) : null}
              <p className="text-2xs leading-5 text-muted">
                Penarikan tidak otomatis mentransfer dana. Admin platform memverifikasi dan menandai pembayaran
                secara manual. Buku kas toko mencatat pengeluaran saat status menjadi dibayar.
              </p>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
