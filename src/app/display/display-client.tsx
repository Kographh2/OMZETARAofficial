"use client";
import {PaymentSound} from "@/components/payment-sound";

import { useEffect, useState } from "react";
import { Banknote, CheckCircle2, MonitorSmartphone, QrCode, RefreshCw, WifiOff } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { BrandMark } from "@/components/brand";
import { cn, formatIDR } from "@/lib/utils";
import { createBrowserSupabase } from "@/lib/supabase/client";
import {
  CUSTOMER_DISPLAY_READY_EVENT,
  CUSTOMER_DISPLAY_STATE_EVENT,
  customerDisplayChannelName,
  emptyCustomerDisplayState,
  normalizeCustomerDisplayState,
  type CustomerDisplayState,
} from "@/lib/customer-display";

type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "error";

const PAYMENT_LABELS: Record<string, string> = {
  awaiting_payment: "Menunggu pembayaran",
  awaiting_customer: "Menunggu pembayaran",
  paid: "Lunas",
  failed: "Pembayaran gagal",
  expired: "Pembayaran kedaluwarsa",
  cancelled: "Pembayaran dibatalkan",
  refunded: "Dana dikembalikan",
};

function statusTone(status: string | null): string {
  if (status === "paid") return "border-positive/25 bg-positiveSoft text-positive";
  if (status === "failed" || status === "cancelled" || status === "expired" || status === "refunded") {
    return "border-danger/20 bg-dangerSoft text-danger";
  }
  return "border-warning/25 bg-warningSoft text-warning";
}

function connectionCopy(status: ConnectionStatus): string {
  if (status === "connected") return "Terhubung ke kasir";
  if (status === "connecting") return "Menghubungkan…";
  if (status === "reconnecting") return "Menyambung ulang…";
  return "Koneksi terputus";
}

export function DisplayClient({
  channelKey,
  tenantName,
  deviceName,
  branchName,
}: {
  channelKey: string;
  tenantName: string;
  deviceName: string;
  branchName: string | null;
}) {
  const [state, setState] = useState<CustomerDisplayState>(() => emptyCustomerDisplayState(tenantName));
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [lastMessageAt, setLastMessageAt] = useState<string | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);

  useEffect(() => {
    let active = true;
    let channel: RealtimeChannel | null = null;
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setConnection("error");
      return;
    }

    setConnection("connecting");
    channel = supabase
      .channel(customerDisplayChannelName(channelKey), {
        config: { broadcast: { self: false } },
      })
      .on("broadcast", { event: CUSTOMER_DISPLAY_STATE_EVENT }, (message) => {
        if (!active) return;
        const next = normalizeCustomerDisplayState(message.payload, tenantName);
        if (!next) return;
        setState(next);
        setLastMessageAt(new Date().toISOString());
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setConnection("connected");
          void channel
            ?.send({ type: "broadcast", event: CUSTOMER_DISPLAY_READY_EVENT, payload: {} })
            .catch(() => undefined);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnection("error");
        } else if (status === "CLOSED") {
          setConnection("reconnecting");
        }
      });

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [channelKey, reconnectNonce, tenantName]);

  const paid = state.paymentStatus === "paid";
  const hasItems = state.items.length > 0;
  const showQris = Boolean(state.qrisDataUrl) && state.paymentMethod === "qris" && !paid;
  const showCash = state.paymentMethod === "cash" && !paid;

  return (
    <main className="flex min-h-dvh flex-col">
      <PaymentSound id={state.orderNumber??"display"} paid={paid}/>
      <header className="border-b border-line bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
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
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-medium",
                connection === "connected"
                  ? "border-positive/25 bg-positiveSoft text-positive"
                  : connection === "error"
                    ? "border-danger/20 bg-dangerSoft text-danger"
                    : "border-line bg-paper text-muted",
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              {connectionCopy(connection)}
            </span>
            <span className="hidden text-2xs text-muted sm:inline">{deviceName}</span>
            <button
              type="button"
              onClick={() => setReconnectNonce((value) => value + 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-line bg-white text-muted hover:text-ink"
              aria-label="Sambung ulang layar"
              title="Sambung ulang"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {connection !== "connected" ? (
        <div className="border-b border-warning/25 bg-warningSoft px-4 py-2 text-center text-xs text-warning">
          <WifiOff className="mr-1 inline h-3 w-3" />
          {connection === "error"
            ? "Layar tidak dapat terhubung. Pastikan internet stabil lalu tekan tombol sambung ulang."
            : "Menunggu koneksi ke kasir. Layar akan tersambung otomatis."}
        </div>
      ) : null}

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)] lg:p-6">
        <section className="flex min-h-[420px] flex-col rounded border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                {state.mode === "order" ? "Pesanan" : "Keranjang"}
              </p>
              <p className="mt-0.5 text-lg font-semibold text-ink">
                {state.orderNumber ?? (state.mode === "order" ? "Pesanan baru" : "Pesanan Anda")}
              </p>
            </div>
            {state.paymentStatus ? (
              <span className={cn("rounded-full border px-3 py-1 text-xs font-medium", statusTone(state.paymentStatus))}>
                {PAYMENT_LABELS[state.paymentStatus] ?? state.paymentStatus}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <MonitorSmartphone className="h-3.5 w-3.5" /> Layar pelanggan
              </span>
            )}
          </div>

          {hasItems ? (
            <ol className="divide-y divide-line">
              {state.items.map((item, index) => (
                <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-4 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink sm:text-base">
                      <span className="mr-2 tabular-nums text-muted">{item.quantity}×</span>
                      {item.name}
                    </p>
                    {item.modifiers?.length ? (
                      <p className="mt-0.5 text-xs leading-5 text-muted">{item.modifiers.join(" · ")}</p>
                    ) : null}
                    <p className="mt-0.5 text-2xs text-muted">{formatIDR(item.unitPriceIdr)} / item</p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-ink sm:text-base">
                    {formatIDR(item.lineTotalIdr)}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-paper text-muted">
                <MonitorSmartphone className="h-5 w-5" />
              </span>
              <p className="mt-4 text-lg font-semibold text-ink">Selamat datang di {tenantName}</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-muted">
                Item yang dipilih kasir akan muncul di sini secara otomatis. Tidak perlu menyentuh layar ini.
              </p>
            </div>
          )}

          {state.message ? (
            <div className="mx-4 mb-4 mt-auto rounded border border-line bg-paper px-3 py-2 text-xs leading-5 text-muted sm:mx-5">
              {state.message}
            </div>
          ) : null}
        </section>

        <aside className="flex flex-col gap-4">
          <section className="rounded border border-line bg-white">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Ringkasan</h2>
            </div>
            <dl className="space-y-2 px-4 py-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatIDR(state.subtotalIdr)}</dd>
              </div>
              {state.discountIdr > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Diskon</dt>
                  <dd className="tabular-nums text-positive">−{formatIDR(state.discountIdr)}</dd>
                </div>
              ) : null}
              {state.taxIdr > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Pajak</dt>
                  <dd className="tabular-nums text-ink">{formatIDR(state.taxIdr)}</dd>
                </div>
              ) : null}
              {state.serviceChargeIdr > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Biaya layanan</dt>
                  <dd className="tabular-nums text-ink">{formatIDR(state.serviceChargeIdr)}</dd>
                </div>
              ) : null}
              {state.platformFeeIdr > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Biaya platform</dt>
                  <dd className="tabular-nums text-ink">{formatIDR(state.platformFeeIdr)}</dd>
                </div>
              ) : null}
              <div className="flex items-end justify-between gap-4 border-t border-line pt-3">
                <dt className="text-sm font-semibold text-ink">{state.mode === "order" ? "Total pesanan" : "Total sementara"}</dt>
                <dd className="text-xl font-bold tabular-nums text-ink">{formatIDR(state.totalIdr)}</dd>
              </div>
            </dl>
          </section>

          {showQris ? (
            <section className="rounded border border-accent/30 bg-white p-4 text-center">
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-ink">
                <QrCode className="h-4 w-4 text-accent" /> Scan QRIS
              </div>
              <p className="mt-1 text-xs leading-5 text-muted">Mendukung semua aplikasi pembayaran QRIS.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={state.qrisDataUrl ?? ""}
                alt="Kode QRIS untuk pembayaran"
                className="mx-auto mt-3 h-auto w-full max-w-[280px] rounded border border-line bg-white p-2"
              />
              <p className="mt-3 text-2xs text-muted">Nominal sudah terisi. Pastikan nama merchant sesuai.</p>
            </section>
          ) : null}

          {showCash ? (
            <section className="rounded border border-line bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Banknote className="h-4 w-4 text-accent" /> Pembayaran tunai
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">
                Serahkan pembayaran ke kasir. Pesanan dinyatakan lunas setelah kasir mengonfirmasi uang diterima.
              </p>
            </section>
          ) : null}

          {paid ? (
            <section className="rounded border border-positive/30 bg-positiveSoft p-4 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-positive" />
              <p className="mt-2 text-lg font-semibold text-positive">Pembayaran diterima</p>
              <p className="mt-1 text-xs leading-5 text-positive/80">Terima kasih. Silakan tunggu pesanan disiapkan.</p>
            </section>
          ) : null}

          {state.paymentMethod === "cash" && state.paymentStatus === "awaiting_customer" ? (
            <div className="rounded border border-warning/25 bg-warningSoft px-4 py-3 text-xs leading-5 text-warning">
              Pesanan tunai online menunggu konfirmasi kasir. Jangan selesaikan pembayaran sebelum kasir menerima uang.
            </div>
          ) : null}

          <p className="mt-auto text-center text-2xs leading-5 text-muted">
            Layar ini hanya menampilkan ringkasan. Pembayaran sah hanya setelah dikonfirmasi kasir atau penyedia QRIS.
            {lastMessageAt ? ` Diperbarui ${new Date(lastMessageAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}.` : ""}
          </p>
        </aside>
      </div>
    </main>
  );
}
