import { useEffect, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { api } from "../lib/api/api";
import { paymentState, validateTicket } from "../lib/pos/qris";
import { formatRupiah } from "../lib/format";
import type { Order } from "../types/api";
import { QrImage, type QrView } from "./CustomerDisplay";
import { Button, Alert } from "./ui";
import logo from "../../../../public/brand/omzetara-wordmark.svg";

export function QrisPanel({
  order,
  token,
  tenantId,
  onPaid,
  onLeave,
  onQr,
  monitor,
  cashPortion,
}: {
  cashPortion?: number;
  order: Order;
  token: string;
  tenantId: string;
  onPaid: (order: Order) => void;
  onLeave: () => void;
  onQr: (qr: QrView | null) => void;
  monitor: ReactNode;
}) {
  const [cash, setCash] = useState(cashPortion ?? 0);
  const due = order.total_idr - cash;
  const [view, setView] = useState<QrView | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Menyiapkan QRIS…");
  const [attempt, setAttempt] = useState(0);
  const paid = useRef(onPaid);
  paid.current = onPaid;
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = setInterval(() => setNow(Date.now()), 500);
    const show = (qr: QrView | null) => {
      setView(qr);
      onQr(qr);
    };
    setError("");
    setStatus("Menyiapkan QRIS…");
    show(null);
    async function start() {
      try {
        const ticket = await api.qris(order.id, token, tenantId, cashPortion);
        if (stopped) return;
        validateTicket(ticket, order, cashPortion);
        setCash(ticket.cashPortionIdr ?? 0);
        const image = await QRCode.toDataURL(ticket.content, {
          width: 640,
          margin: 4,
          errorCorrectionLevel: "M",
        });
        if (stopped) return;
        const expires = Date.parse(ticket.expiresAt);
        show({
          paymentId: ticket.paymentId,
          cash: ticket.cashPortionIdr ?? 0,
          image,
          expires,
          amount: ticket.amountIdr,
          sandbox: ticket.environment === "sandbox",
        });
        setStatus("Menunggu konfirmasi pembayaran");
        async function poll() {
          try {
            const current = await api.order(order.id, token, tenantId);
            if (stopped) return;
            const state = paymentState(current, ticket);
            setError("");
            if (state === "paid") {
              show(null);
              paid.current(current);
              return;
            }
            if (state === "stopped") {
              show(null);
              setStatus("QRIS tidak aktif. Periksa riwayat pesanan.");
              return;
            }
            if (state === "review") {
              show(null);
              setStatus("Pembayaran sedang diperiksa. Jangan bayar ulang.");
            }
          } catch {
            if (stopped) return;
            setError(
              "Koneksi terputus. Status akan diperiksa kembali. Jangan bayar ulang.",
            );
          }
          if (Date.now() < expires + 60000) timer = setTimeout(poll, 4000);
          else {
            show(null);
            setStatus("Pemeriksaan berakhir. Periksa status di Riwayat.");
          }
        }
        timer = setTimeout(poll, 4000);
      } catch (e) {
        if (stopped) return;
        setStatus("");
        setError(
          e instanceof Error ? e.message : "Tidak dapat menyiapkan QRIS.",
        );
      }
    }
    // Defer the side effect past React's initial Strict Mode cleanup.
    timer = setTimeout(start, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
      onQr(null);
    };
  }, [order, token, tenantId, onQr, attempt, cashPortion]);
  return (
    <main className="payment-page">
      <section className="payment-card qris-panel">
        <div className="qr-top">
          <img src={logo} alt="OMZETARA" width="138" />
          {monitor}
        </div>
        <h1>{cash ? "Sisa pembayaran QRIS" : "Bayar QRIS"}</h1>
        {cash > 0 && (
          <p>
            Total {formatRupiah(order.total_idr)} · Tunai {formatRupiah(cash)}.
            Simpan tunai terpisah sampai QRIS berhasil. Jika gagal atau
            kedaluwarsa, periksa status sebelum mengembalikan tunai.
          </p>
        )}
        <p className="muted">Pesanan {order.order_number}</p>
        <strong className="qr-total">
          {formatRupiah(view?.amount ?? due)}
        </strong>
        {view && view.amount > due && (
          <small>
            Termasuk selisih biaya {formatRupiah(view.amount - due)}
          </small>
        )}
        {view && <QrImage qr={view} now={now} />}
        {status && <p role="status">{status}</p>}
        {error && <Alert>{error}</Alert>}
        {error && !view && (
          <Button
            className="btn-block"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Periksa kembali
          </Button>
        )}
        <Button className="btn-block" variant="secondary" onClick={onLeave}>
          Kembali ke kasir
        </Button>
        <small>
          Menutup layar tidak membatalkan pembayaran. Cek kembali melalui
          Riwayat.
        </small>
      </section>
    </main>
  );
}
