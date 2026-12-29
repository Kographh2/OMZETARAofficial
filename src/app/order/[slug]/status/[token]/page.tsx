import {HolidayNotice} from "@/components/holiday-notice";
import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { CheckCircle2, Clock, ExternalLink, QrCode, RefreshCw, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { NoticeFromQuery } from "@/components/ui/notice";
import { StorefrontBrandMark } from "@/components/storefront-brand";
import { getAppUrl } from "@/lib/config";
import { getAssetUrl } from "@/lib/storage";
import { resolveStorefrontBrand } from "@/lib/storefront-brand";
import { qrisDetailsFromMetadata } from "@/lib/payments/qris";
import { getPublicOrderStatus } from "@/lib/storefront";
import { cashStatusUrl } from "@/lib/cash-token";
import { formatDateTime, formatIDR } from "@/lib/utils";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  paymentMethodLabel,
  paymentStatusTone,
} from "@/lib/orders/status";
import { AutoRefresh } from "./auto-refresh";
import type { OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Status pesanan",
  robots: { index: false, follow: false },
};

const STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "ready", "completed"];

export default async function PublicOrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<{ cashToken?: string }>;
}) {
  const { slug, token } = await params;
  const { cashToken: cashTokenParam } = await searchParams;
  const data = await getPublicOrderStatus(slug, token, cashTokenParam);

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col bg-paper">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-14 max-w-2xl items-center px-4">
            <span className="text-sm font-semibold tracking-tight text-ink">Status pesanan</span>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-sm rounded border border-line bg-white p-7 text-center">
            <XCircle className="mx-auto h-6 w-6 text-muted" />
            <h1 className="mt-3 text-base font-semibold text-ink">Pesanan tidak ditemukan</h1>
            <p className="mt-2 text-sm leading-6 text-muted">Tautan status mungkin tidak lengkap atau sudah tidak berlaku.</p>
          </div>
        </main>
      </div>
    );
  }

  const { order, items, payment, cashToken, tenantName, tenantSlug, customization, planCode, settings } = data;
  const brand = resolveStorefrontBrand({
    tenantName,
    planCode,
    logoUrl: getAssetUrl(customization?.logo_path),
  });
  const currentIndex = STEPS.indexOf(order.status);
  const cancelled = order.status === "cancelled";
  const paid = order.paid_at !== null || payment?.status === "paid";
  const va=payment?.metadata?.va as {expected:number;code:string;fee:number;live:boolean;expires:string}|undefined
  const counterOnly=data.counter||payment?.metadata?.counter_only===true;
  const qris = payment&&(!counterOnly||(data.phone&&payment.metadata?.environment==="production"&&payment.metadata?.desktop_qris===true)) ? qrisDetailsFromMetadata(payment.metadata) : null;
  const matchImage=counterOnly&&!paid&&!cancelled&&!payment?.metadata?.qris?await QRCode.toDataURL("OMZ:ORDER:"+order.order_number,{width:280,margin:4}):null;
  const showQris = (!counterOnly||!!qris?.expiresAt&&Date.parse(qris.expiresAt)>Date.now())&&!paid && payment?.status === "awaiting_customer" && Boolean(qris?.content);
  const showCashQr =
    !paid &&
    payment?.payment_method === "cash" &&
    order.source === "self_order" &&
    payment.status === "awaiting_customer" &&
    Boolean(cashToken);
  const cashQrUrl = cashToken ? cashStatusUrl(tenantSlug, token, cashToken.token) : null;
  const [qrisImage, cashQrImage] = await Promise.all([
    showQris && qris ? QRCode.toDataURL(qris.content, { width: 320, margin: 1 }) : Promise.resolve(null),
    showCashQr && cashQrUrl ? QRCode.toDataURL(cashQrUrl, { width: 320, margin: 1 }) : Promise.resolve(null),
  ]);
  const qrisExpiry = qris?.expiresAt ? formatDateTime(qris.expiresAt) : null;
  const cashExpiry = cashToken ? formatDateTime(cashToken.expiresAt) : null;

  return (
    <div className="min-h-screen bg-paper">
      <NoticeFromQuery />

      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <StorefrontBrandMark brand={brand} />
          <Link href={`/order/${tenantSlug}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
            <ExternalLink className="h-3 w-3" /> Menu {tenantName}
          </Link>
        </div>
      </header>

      <HolidayNotice initial={Date.now()}/>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <AutoRefresh payment={counterOnly&&!paid?(payment?payment.id+":"+payment.status:""):undefined} key={order.id} slug={slug} token={token} orderId={order.id} status={order.status} paid={paid} paidAt={order.paid_at} initial={data.queue}/>
        <div className="rounded border border-line bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-2xs font-medium uppercase tracking-wider text-muted">Nomor pesanan</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">{order.order_number}</h1>
              <p className="mt-1 text-xs text-muted">{tenantName} · {formatDateTime(order.created_at)}</p>
            </div>
            <Badge tone={cancelled ? "danger" : order.status === "completed" ? "positive" : "info"}>
              {ORDER_STATUS_LABELS[order.status]}
            </Badge>
          </div>

          {cancelled ? (
            <div className="mt-5 rounded border border-danger/25 bg-dangerSoft px-3 py-2.5 text-xs leading-5 text-danger">
              Pesanan ini dibatalkan. Hubungi kasir jika Anda memerlukan bantuan.
            </div>
          ) : (
            <ol className="mt-6 space-y-0">
              {STEPS.map((step, index) => {
                const done = currentIndex >= index;
                const active = currentIndex === index;
                return (
                  <li key={step} className="relative flex items-start gap-3 pb-5 last:pb-0">
                    {index < STEPS.length - 1 ? (
                      <span className={`absolute left-[9px] top-5 h-full w-px ${done ? "bg-positive" : "bg-line"}`} aria-hidden />
                    ) : null}
                    <span className={`relative mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border ${done ? "border-positive bg-positive text-white" : "border-line bg-white text-muted"}`}>
                      {done ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <div>
                      <p className={`text-sm ${active ? "font-semibold text-ink" : done ? "font-medium text-ink" : "text-muted"}`}>
                        {ORDER_STATUS_LABELS[step]}
                      </p>
                      {active ? <p className="text-2xs text-muted">Status saat ini. Halaman diperbarui otomatis tiap 30 detik.</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Pembaruan otomatis aktif</span>
            <Link href={`/order/${tenantSlug}/status/${token}`} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              <RefreshCw className="h-3 w-3" /> Muat ulang
            </Link>
          </div>
        </div>

        <div className="mt-4 rounded border border-line bg-white">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">Rincian pesanan</h2>
          </div>
          <div className="divide-y divide-line">
            {items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div>
                  <p className="text-sm text-ink">{item.product_name_snapshot} <span className="text-muted">× {Number(item.quantity)}</span></p>
                  {Array.isArray(item.options_snapshot) && item.options_snapshot.length > 0 ? (
                    <p className="mt-0.5 text-2xs text-muted">
                      {item.options_snapshot.map((option: { name?: string; value?: string }) => `${option.name ?? ""}: ${option.value ?? ""}`).join(", ")}
                    </p>
                  ) : null}
                </div>
                <p className="shrink-0 text-sm tabular-nums">{formatIDR(item.line_total_idr)}</p>
              </div>
            ))}
          </div>
          <dl className="border-t border-line px-4 py-3 text-xs">
            <div className="flex justify-between py-0.5 text-muted"><dt>Subtotal</dt><dd className="tabular-nums">{formatIDR(order.subtotal_idr)}</dd></div>
            {order.discount_idr > 0 ? <div className="flex justify-between py-0.5 text-muted"><dt>Diskon</dt><dd className="tabular-nums">−{formatIDR(order.discount_idr)}</dd></div> : null}
            {order.service_charge_idr > 0 ? <div className="flex justify-between py-0.5 text-muted"><dt>Service</dt><dd className="tabular-nums">{formatIDR(order.service_charge_idr)}</dd></div> : null}
            {order.tax_idr > 0 ? <div className="flex justify-between py-0.5 text-muted"><dt>Pajak (1%)</dt><dd className="tabular-nums">{formatIDR(order.tax_idr)}</dd></div> : null}
            {order.platform_fee_idr > 0 ? <div className="flex justify-between py-0.5 text-muted"><dt>Biaya platform</dt><dd className="tabular-nums">{formatIDR(order.platform_fee_idr)}</dd></div> : null}
            <div className="mt-1 flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink"><dt>Total</dt><dd className="tabular-nums">{formatIDR(order.total_idr)}</dd></div>
          </dl>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs">
            <span className="text-muted">Pembayaran · {counterOnly&&!paid?"QRIS di kasir":paymentMethodLabel(payment?.payment_method)}</span>
            {paid ? (
              <Badge tone="positive">Lunas</Badge>
            ) : payment ? (
              <Badge tone={paymentStatusTone(payment.status)}>{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</Badge>
            ) : (
              <Badge tone="warning">Belum dibayar</Badge>
            )}
          </div>
        </div>

        {!paid&&!cancelled&&va&&payment?.status==="awaiting_customer"&&<section className="card-base space-y-2 p-5">
<h2 className="font-semibold">Virtual Account · {String(payment.metadata?.channel)}</h2>
{!va.live&&<strong>SANDBOX · Jangan bayar dengan uang asli</strong>}
{Date.parse(va.expires)>Date.now()?<><strong className="block break-all text-xl tracking-wide">{va.code}</strong><p>{formatIDR(va.expected)} · Biaya bank {formatIDR(va.fee)}</p><p>Periksa nominal akhir di bank. Berlaku sampai {formatDateTime(va.expires)}.</p></>:<p>Kode kedaluwarsa. Periksa status di kasir.</p>}</section>}
        {!paid && showQris && qrisImage ? (
          <div className="mt-4 rounded border border-line bg-white p-4">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink">Pembayaran QRIS</h2>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              Pindai QR ini dengan aplikasi bank atau dompet digital. Nominal{" "}
              <span className="font-semibold text-ink">{formatIDR(payment?.amount_idr ?? order.total_idr)}</span>.
            </p>
            <div className="mt-3 flex justify-center rounded border border-line bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrisImage} alt="QRIS pembayaran" width={280} height={280} className="h-auto w-full max-w-[280px]" />
            </div>
            {qrisExpiry ? (
              <p className="mt-2 text-2xs text-muted">QR berlaku sampai {qrisExpiry} WIB.</p>
            ) : null}
            <p className="mt-2 rounded border border-positive/20 bg-positiveSoft px-2.5 py-2 text-2xs leading-4 text-positive">
              Status lunas hanya dicatat setelah BinderPay mengirim konfirmasi pembayaran yang terverifikasi.
              Jangan tutup halaman ini sampai status berubah.
            </p>
          </div>
        ) : null}

        {!paid && showCashQr && cashQrImage ? (
          <div className="mt-4 rounded border border-line bg-white p-4">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink">Konfirmasi Pembayaran Tunai</h2>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              Tunjukkan QR ini kepada kasir setelah uang tunai diterima. Kasir akan memindai kode dan
              mengonfirmasi pembayaran. Pesanan belum lunas sampai konfirmasi tersebut.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
              <div className="flex justify-center rounded border border-line bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cashQrImage} alt="Kode konfirmasi pembayaran tunai" width={280} height={280} className="h-auto w-full max-w-[240px]" />
              </div>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Nomor pesanan</dt>
                  <dd className="text-right font-medium">{order.order_number}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Toko</dt>
                  <dd className="text-right font-medium">{tenantName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Total</dt>
                  <dd className="text-right font-semibold tabular-nums">{formatIDR(payment?.amount_idr ?? order.total_idr)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Status</dt>
                  <dd className="text-right font-medium text-warning">Menunggu pembayaran tunai</dd>
                </div>
                {cashExpiry ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">QR berlaku sampai</dt>
                    <dd className="text-right">{cashExpiry} WIB</dd>
                  </div>
                ) : null}
              </dl>
            </div>
            <p className="mt-2 text-2xs leading-4 text-muted">
              Jangan bagikan QR ini kepada orang lain. Setelah kasir mengonfirmasi, status akan berubah
              menjadi Lunas dan kode ini tidak dapat dipakai lagi.
            </p>
          </div>
        ) : null}

        {!paid && !cancelled && !va && !showQris && !showCashQr ? (
          <div className="mt-4 rounded border border-line bg-white p-4 text-xs leading-5 text-muted">
            {matchImage&&<div className="text-center"><b>QR pesanan · Tunjukkan ke kasir</b><img className="mx-auto w-56" alt="QR nomor pesanan" src={matchImage}/><p>QR ini hanya untuk mencocokkan pesanan.</p></div>}
            <p className="font-medium text-ink">Pembayaran</p>
            <p className="mt-1">
              {counterOnly
                ? "Setelah kasir mengonfirmasi, gunakan QRIS di HP atau layar kasir dan tunggu status Lunas. Jika Anda sudah membayar, minta kasir memeriksa transaksi sebelum membayar lagi."
                : payment
                ? "Pembayaran belum selesai. Tunjukkan halaman ini ke kasir untuk bantuan."
                : "Data pembayaran belum tersedia. Tunjukkan halaman ini ke kasir."}
            </p>
          </div>
        ) : null}

        {paid ? (
          <div className="mt-4 rounded border border-positive/25 bg-positiveSoft p-4 text-xs leading-5 text-positive">
            <p className="font-medium">Pembayaran terverifikasi</p>
            <p className="mt-1">
              {paymentMethodLabel(payment?.payment_method)}
              {payment?.paid_at ? ` · ${formatDateTime(payment.paid_at)}` : ""}. Terima kasih.
            </p>
          </div>
        ) : null}

        <div className="mt-4 rounded border border-line bg-paper p-4 text-2xs leading-5 text-muted">
          Simpan tautan halaman ini untuk memantau pesanan. Jangan bagikan tautan kepada orang yang
          tidak berkepentingan. {order.notes ? `Catatan: ${order.notes}` : ""}
          {settings.receipt_footer ? ` ${settings.receipt_footer}` : ""}
        </div>

        <p className="mt-6 text-center text-2xs text-muted">
          <Link href={`/order/${tenantSlug}`} className="hover:underline">Kembali ke menu {tenantName}</Link>
        </p>
      </main>
    </div>
  );
}

