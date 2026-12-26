import Link from "next/link";
import { ArrowLeft, Banknote, CheckCircle2, QrCode } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { cn, formatDateTime, formatIDR } from "@/lib/utils";

export interface OrderDisplayItem {
  name: string;
  quantity: number;
  unitPriceIdr: number;
  lineTotalIdr: number;
  modifiers: string[];
}

export function OrderDisplayPanel({
  orderId,
  orderNumber,
  queueNumber,
  tenantName,
  branchName,
  items,
  totals,
  paymentMethod,
  paymentStatus,
  qrisDataUrl,
  qrisExpiresAt,
  orderQrDataUrl,
  isPaid,
}: {
  orderId: string;
  orderNumber: string;
  queueNumber?:string;
  tenantName: string;
  branchName: string | null;
  items: OrderDisplayItem[];
  totals: {
    subtotalIdr: number;
    discountIdr: number;
    taxIdr: number;
    serviceChargeIdr: number;
    platformFeeIdr: number;
    totalIdr: number;
  };
  paymentMethod: string | null;
  paymentStatus: string | null;
  qrisDataUrl: string | null;
  qrisExpiresAt: string | null;
  orderQrDataUrl: string | null;
  isPaid: boolean;
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper">
      <header className="border-b border-line bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark />
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-[-0.04em] text-ink">OMZETARA</p>
              <p className="truncate text-xs text-muted">
                {tenantName}
                {branchName ? ` · ${branchName}` : ""}
              </p>
            </div>
          </div>
          <Link
            href={`/orders/${orderId}`}
            className="inline-flex items-center gap-1 rounded border border-line bg-white px-2.5 py-1.5 text-2xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3 w-3" /> Tutup tampilan
          </Link>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-4 p-4 md:grid-cols-[minmax(0,1fr)_320px] md:p-6">
        <section className="rounded border border-line bg-white">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Pesanan</p>
            <p className="mt-0.5 text-xl font-bold text-ink">{orderNumber}</p>
            {queueNumber&&<p className="font-semibold text-accent">Antrean {queueNumber}</p>}
          </div>
          <ol className="divide-y divide-line">
            {items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-4 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-base font-medium text-ink">
                    <span className="mr-2 tabular-nums text-muted">{item.quantity}×</span>
                    {item.name}
                  </p>
                  {item.modifiers.length ? (
                    <p className="mt-0.5 text-xs leading-5 text-muted">{item.modifiers.join(" · ")}</p>
                  ) : null}
                  <p className="mt-0.5 text-2xs text-muted">{formatIDR(item.unitPriceIdr)} / item</p>
                </div>
                <p className="shrink-0 text-base font-semibold tabular-nums text-ink">{formatIDR(item.lineTotalIdr)}</p>
              </li>
            ))}
          </ol>
          <dl className="space-y-2 border-t border-line px-4 py-3 text-sm sm:px-5">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums text-ink">{formatIDR(totals.subtotalIdr)}</dd>
            </div>
            {totals.discountIdr > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Diskon</dt>
                <dd className="tabular-nums text-positive">−{formatIDR(totals.discountIdr)}</dd>
              </div>
            ) : null}
            {totals.taxIdr > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Pajak</dt>
                <dd className="tabular-nums text-ink">{formatIDR(totals.taxIdr)}</dd>
              </div>
            ) : null}
            {totals.serviceChargeIdr > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Biaya layanan</dt>
                <dd className="tabular-nums text-ink">{formatIDR(totals.serviceChargeIdr)}</dd>
              </div>
            ) : null}
            {totals.platformFeeIdr > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Biaya platform</dt>
                <dd className="tabular-nums text-ink">{formatIDR(totals.platformFeeIdr)}</dd>
              </div>
            ) : null}
            <div className="flex items-end justify-between gap-4 border-t border-line pt-3">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-2xl font-bold tabular-nums text-ink">{formatIDR(totals.totalIdr)}</dd>
            </div>
          </dl>
        </section>

        <aside className="space-y-4">
          {isPaid ? (
            <section className="rounded border border-positive/30 bg-positiveSoft p-5 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-positive" />
              <p className="mt-2 text-lg font-semibold text-positive">Pembayaran diterima</p>
              <p className="mt-1 text-xs leading-5 text-positive/80">Terima kasih. Pesanan akan segera disiapkan.</p>
            </section>
          ) : qrisDataUrl ? (
            <section className="rounded border border-accent/30 bg-white p-4 text-center">
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-ink">
                <QrCode className="h-4 w-4 text-accent" /> Scan QRIS
              </div>
              <p className="mt-1 text-xs text-muted">Nominal sudah terisi.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrisDataUrl}
                alt="Kode QRIS pembayaran pesanan"
                className="mx-auto mt-3 h-auto w-full max-w-[280px] rounded border border-line bg-white p-2"
              />
              {qrisExpiresAt ? <p className="mt-2 text-2xs text-muted">Berlaku sampai {formatDateTime(qrisExpiresAt)}</p> : null}
            </section>
          ) : paymentMethod === "cash" ? (
            <section className="rounded border border-line bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Banknote className="h-4 w-4 text-accent" /> Bayar tunai
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">
                Pindai QR untuk membuka status pesanan. Pembayaran tunai dikonfirmasi kasir setelah uang diterima.
              </p>
              {orderQrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={orderQrDataUrl}
                  alt="QR status pesanan tunai"
                  className="mx-auto mt-3 h-auto w-full max-w-[220px] rounded border border-line bg-white p-2"
                />
              ) : null}
            </section>
          ) : (
            <section className="rounded border border-line bg-white p-4">
              <p className="text-sm font-semibold text-ink">Belum ada pembayaran</p>
              <p className="mt-1 text-sm leading-6 text-muted">Silakan lanjutkan pembayaran di kasir.</p>
            </section>
          )}

          {paymentStatus && !isPaid ? (
            <div
              className={cn(
                "rounded border px-4 py-3 text-xs leading-5",
                paymentStatus === "awaiting_customer" && paymentMethod === "cash"
                  ? "border-warning/25 bg-warningSoft text-warning"
                  : "border-line bg-white text-muted",
              )}
            >
              {paymentStatus === "awaiting_customer" && paymentMethod === "cash"
                ? "Menunggu konfirmasi tunai dari kasir."
                : paymentStatus === "awaiting_customer" || paymentStatus === "awaiting_payment"
                  ? "Menunggu pembayaran QRIS."
                  : paymentStatus === "failed" || paymentStatus === "expired" || paymentStatus === "cancelled"
                    ? "Pembayaran belum berhasil. Minta kasir membuat pembayaran baru."
                    : null}
            </div>
          ) : null}

          <p className="text-center text-2xs leading-5 text-muted">
            Tampilan ini bukan bukti pembayaran. Status mengikuti data server dan diperbarui otomatis.
          </p>
        </aside>
      </div>
    </main>
  );
}
