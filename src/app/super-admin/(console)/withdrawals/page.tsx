import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Wallet } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import type { Withdrawal, WithdrawalStatus } from "@/lib/types";
import { formatDate, formatDateTime, formatIDR } from "@/lib/utils";
import { reviewWithdrawalAction } from "@/app/super-admin/withdrawals/actions";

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

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "Semua" },
  { value: "requested", label: "Diajukan" },
  { value: "approved", label: "Disetujui" },
  { value: "processing", label: "Diproses" },
  { value: "paid", label: "Dibayar" },
  { value: "rejected", label: "Ditolak" },
];

const VALID_STATUSES = new Set(["requested", "approved", "processing", "paid", "rejected", "cancelled"]);

export default async function PlatformWithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const status = params.status && VALID_STATUSES.has(params.status) ? params.status : "";
  const admin = createAdminClient();

  let query = admin.from("withdrawals").select("*").order("requested_at", { ascending: false }).limit(200);
  if (status) query = query.eq("status", status);
  const { data: withdrawalData, error } = await query;
  const withdrawals = (withdrawalData ?? []) as Withdrawal[];

  const [{ data: tenantData }, { data: summaryData }] = await Promise.all([
    admin.from("tenants").select("id, name").order("name"),
    admin.from("withdrawals").select("status, amount_idr"),
  ]);
  const ids=[...new Set(withdrawals.map(w=>w.tenant_id))]
  const {data:coverage}=ids.length?await admin.from("withdrawal_coverage").select("tenant_id,balance,reserved").in("tenant_id",ids):{data:[]}
  const covered=new Set((coverage??[]).filter(r=>Number(r.balance)>=Number(r.reserved)).map(r=>r.tenant_id))
  const tenantNames = new Map((tenantData ?? []).map((tenant) => [tenant.id, tenant.name]));

  const requesterIds = Array.from(
    new Set(withdrawals.map((withdrawal) => withdrawal.requested_by).filter(Boolean)),
  ) as string[];
  const { data: profileData } = requesterIds.length
    ? await admin.from("profiles").select("id, display_name, email").in("id", requesterIds)
    : { data: [] };
  const requesters = new Map(
    (profileData ?? []).map((profile) => [profile.id, profile.display_name || profile.email || "Pengguna"]),
  );

  const summary = (summaryData ?? []) as Array<{ status: WithdrawalStatus; amount_idr: number }>;
  const pendingCount = summary.filter((row) => row.status === "requested").length;
  const processingCount = summary.filter((row) => row.status === "approved" || row.status === "processing").length;
  const pendingAmount = summary
    .filter((row) => row.status === "requested" || row.status === "approved" || row.status === "processing")
    .reduce((sum, row) => sum + Number(row.amount_idr), 0);
  const paidAmount = summary
    .filter((row) => row.status === "paid")
    .reduce((sum, row) => sum + Number(row.amount_idr), 0);

  return (
    <>
      <PageHeader
        title="Penarikan dana tenant"
        description="Setujui pengajuan dan pilih Mulai transfer sebelum membuka aplikasi bank. Transfer dari rekening Anda secara manual. Konfirmasi hanya setelah mutasi bank berhasil."
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">
          {params.notif}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="danger" className="mb-4">
          Data penarikan gagal dimuat. Terapkan migrasi 0011.
        </Alert>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Menunggu tinjauan</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-warning">{pendingCount}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Diproses</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-accent">{processingCount}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Nilai tertunda</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{formatIDR(pendingAmount)}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-3">
          <p className="text-2xs uppercase tracking-wider text-muted">Total dibayar</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-positive">{formatIDR(paidAmount)}</p>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={filter.value ? `/super-admin/withdrawals?status=${filter.value}` : "/super-admin/withdrawals"}
            className={`rounded border px-2.5 py-1 text-2xs font-medium ${
              status === filter.value
                ? "border-ink bg-ink text-white"
                : "border-line bg-white text-ink hover:bg-paper"
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Daftar pengajuan"
          description={`${withdrawals.length} pengajuan${status ? ` berstatus ${STATUS_LABELS[status as WithdrawalStatus]}` : ""}`}
        />
        {withdrawals.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="Tidak ada pengajuan"
            description="Pengajuan penarikan dari tenant akan muncul di sini."
          />
        ) : (
          <ul className="divide-y divide-line">
            {withdrawals.map((withdrawal) => {
              const canTransfer=covered.has(withdrawal.tenant_id)
              const actionable =
                withdrawal.status === "requested" ||
                withdrawal.status === "approved" ||
                withdrawal.status === "processing";
              return (
                <li key={withdrawal.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={STATUS_TONES[withdrawal.status]}>{STATUS_LABELS[withdrawal.status]}</Badge>
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatIDR(withdrawal.amount_idr)}
                        </span>
                        <span className="text-xs text-muted">{tenantNames.get(withdrawal.tenant_id) ?? "Tenant"}</span>
                      </div>
                      <p className="mt-1 text-xs text-ink">
                        {withdrawal.bank_name} · {withdrawal.bank_account_number} · {withdrawal.bank_account_holder}
                      </p>
                      <p className="mt-1 text-2xs text-muted">
                        Diajukan {formatDateTime(withdrawal.requested_at)}
                        {withdrawal.requested_by
                          ? ` oleh ${requesters.get(withdrawal.requested_by) ?? "pengguna"}`
                          : ""}
                        {" · "}target {formatDate(withdrawal.due_date)}
                      </p>
                      {withdrawal.paid_at ? (
                        <p className="mt-0.5 text-2xs text-positive">
                          Dibayar {formatDateTime(withdrawal.paid_at)}
                          {withdrawal.payout_reference ? ` · ${withdrawal.payout_reference}` : ""}
                        </p>
                      ) : null}
                      {withdrawal.proof_available && <a className="text-xs font-semibold text-accent underline" target="_blank" rel="noopener noreferrer" href={`/api/withdrawals/${withdrawal.id}/receipt`}>Lihat bukti transfer</a>}
                      {withdrawal.review_note ? (
                        <p className="mt-1 rounded border border-line bg-paper px-2 py-1 text-2xs text-muted">
                          Catatan: {withdrawal.review_note}
                        </p>
                      ) : null}
                    </div>
                    <span className="inline-flex items-center gap-1 text-2xs text-muted">
                      {withdrawal.status === "paid" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-positive" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      H+1 hari kerja
                    </span>
                  </div>

                  {actionable ? (
                    <div className="mt-3 flex flex-wrap items-start gap-2">
                      {!canTransfer&&<p role="alert" className="text-sm text-danger">Jangan transfer. Saldo digital terverifikasi tidak mencukupi atau belum dapat diperiksa. Periksa pengajuan dan mutasi bank.</p>}
                      {canTransfer&&withdrawal.status === "requested" ? (
                        <form action={reviewWithdrawalAction}>
                          <input type="hidden" name="withdrawalId" value={withdrawal.id} />
                          <input type="hidden" name="action" value="approve" />
                          <SubmitButton size="sm" variant="secondary" pendingLabel="…">
                            Setujui
                          </SubmitButton>
                        </form>
                      ) : null}
                      {canTransfer&&withdrawal.status === "approved" ? (
                        <form action={reviewWithdrawalAction}>
                          <input type="hidden" name="withdrawalId" value={withdrawal.id} />
                          <input type="hidden" name="action" value="processing" />
                          <SubmitButton size="sm" variant="secondary" pendingLabel="…">
                            Mulai transfer
                          </SubmitButton>
                        </form>
                      ) : null}
                      {canTransfer&&withdrawal.status === "processing" ? (
                        <details className="rounded border border-line bg-white">
                          <summary className="cursor-pointer list-none px-3 py-1.5 text-xs font-medium text-ink">
                            Konfirmasi transfer
                          </summary>
                          <form action={reviewWithdrawalAction} className="w-64 space-y-2 border-t border-line p-2.5">
                            <input type="hidden" name="withdrawalId" value={withdrawal.id} />
                            <input type="hidden" name="action" value="paid" />
                            <p className="text-xs leading-5">Cek mutasi sebelum transfer. Jika status bank masih tertunda, jangan kirim ulang atau menolak pengajuan.</p>
                            <Field label="Referensi transfer" htmlFor={`ref-${withdrawal.id}`} help="Gunakan nomor transaksi unik dari bank.">
                              <input
                                id={`ref-${withdrawal.id}`}
                                name="payoutReference"
                                required
                                minLength={4}
                                maxLength={120}
                                className="input-base"
                                placeholder="TRX-…"
                              />
                            </Field>
                            <Field label="Bukti transfer" htmlFor={`proof-${withdrawal.id}`} help="JPG atau PNG hingga 4 MB. Sembunyikan saldo pribadi dan transaksi lain.">
                              <input id={`proof-${withdrawal.id}`} className="w-full text-xs" type="file" name="proof" required accept="image/jpeg,image/png" />
                            </Field>
                            <label className="block text-xs leading-5"><input type="checkbox" required name="confirmed"/> Bank sudah mengonfirmasi transfer {formatIDR(withdrawal.amount_idr)} ke rekening tujuan.</label>
                            <SubmitButton size="sm" pendingLabel="Menyimpan…">
                              <Banknote className="h-3.5 w-3.5" /> Konfirmasi dibayar
                            </SubmitButton>
                          </form>
                        </details>
                      ) : null}
                      <details className="rounded border border-line bg-white">
                        <summary className="cursor-pointer list-none px-3 py-1.5 text-xs font-medium text-danger">
                          Tolak
                        </summary>
                        <form action={reviewWithdrawalAction} className="w-64 space-y-2 border-t border-line p-2.5">
                          <input type="hidden" name="withdrawalId" value={withdrawal.id} />
                          <input type="hidden" name="action" value="reject" />
                          {withdrawal.status==="processing" && <label className="block text-xs leading-5"><input type="checkbox" required name="confirmed"/> Saya sudah memastikan transfer tidak terkirim dan tidak tertunda di bank.</label>}
                          <Field label="Alasan" htmlFor={`note-${withdrawal.id}`}>
                            <input
                              id={`note-${withdrawal.id}`}
                              name="note"
                              required
                              minLength={3}
                              maxLength={300}
                              className="input-base"
                              placeholder="Rekening tidak valid…"
                            />
                          </Field>
                          <SubmitButton size="sm" variant="danger" pendingLabel="…">
                            Tolak pengajuan
                          </SubmitButton>
                        </form>
                      </details>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-2xs leading-5 text-muted">
        Penandaan dibayar tidak mengirim transfer. Lakukan transfer bank secara manual di luar aplikasi, lalu catat
        referensinya. Aksi tinjauan dicatat di audit log.
      </p>
    </>
  );
}
