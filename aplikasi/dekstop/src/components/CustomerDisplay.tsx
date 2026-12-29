import {PayLogo} from "../../../../src/components/pay-ticket"
import {QrisStage} from "../../../../src/components/qris-stage";
import {QueueBoard,type Board} from "../../../../src/components/queue-live";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Monitor, MonitorCheck, CircleCheck } from "lucide-react";

import { formatRupiah } from "../lib/format";

export type QrView = {
  cash?: number;
  paymentId: string;
  image: string;
  expires: number;
  amount: number;
  sandbox: boolean;
};
export type Sale = {
  playlist?:string[];
  promo?:string;
  board?:Board|null;
  store: string;
  lines: { name: string; count: number; amount: number }[];
  total: number;
  state: "cart" | "cash" | "qris" | "paid";
  qr?: QrView | null;
};

export function useDisplay(sale: Sale | null, purpose:"queue"|"qris") {
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const channel = useRef("");
  const latest = useRef(sale);
  latest.current = sale;
  const bus = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    bus.current?.postMessage(sale);
  }, [sale]);
  useEffect(() => {
    if (!sale && active) {
      setActive(false);
      void invoke("customer_window", {
        channel: channel.current, purpose,
        action: "close",
      }).catch(() => undefined);
    }
  }, [!!sale, active]);
  useEffect(() => {
    if (!active) return;
    const name = channel.current;
    const link = new BroadcastChannel(name);
    bus.current = link;
    let stopped = false;
    const sync = () => link.postMessage(latest.current);
    link.onmessage = sync;
    sync();
    const timer = setInterval(async () => {
      sync();
      try {
        const present = await invoke<boolean>("customer_window", {
          channel: name, purpose,
          action: "check",
        });
        if (!stopped && !present) setActive(false);
      } catch {
        if (!stopped) {
          setActive(false);
          setMessage("Layar pelanggan terputus. Periksa sambungan monitor.");
        }
      }
    }, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
      link.postMessage(null);
      link.close();
      bus.current = null;
    };
  }, [active]);
  async function toggle() {
    setBusy(true);
    setMessage("");
    if (!active) channel.current = crypto.randomUUID();
    try {
      setActive(
        await invoke<boolean>("customer_window", {
          action: active ? "close" : "open",
          channel: channel.current, purpose,
        }),
      );
    } catch (error) {
      setMessage(
        typeof error === "string" ? error : "Gagal mengatur layar pelanggan.",
      );
    } finally {
      setBusy(false);
    }
  }
  return "__TAURI_INTERNALS__" in window ? (
    <>
      <button
        type="button"
        className="btn btn-secondary monitor-toggle"
        aria-pressed={active}
        disabled={busy}
        onClick={toggle}
        title={active ? "Tutup layar pelanggan" : "Buka layar pelanggan"}
      >
        {active ? <MonitorCheck size={18} /> : <Monitor size={18} />}{active ? "Tutup monitor kabel" : "Gunakan monitor kabel"}
      </button>
      {message && (
        <button
          className="toast monitor-error"
          onClick={() => setMessage("")}
          aria-label="Tutup pesan monitor"
        >
          {message} ×
        </button>
      )}
    </>
  ) : null;
}

export function QrImage({ qr, now }: { qr: QrView; now: number }) {
  const seconds = Math.max(0, Math.ceil((qr.expires - now) / 1000));
  return (
    <div className="qr-picture">
      {qr.sandbox && (
        <strong className="test-label">
          SANDBOX · Jangan bayar dengan uang asli
        </strong>
      )}
      {seconds > 0 ? (
        <>
          <PayLogo code="QRIS"/><img src={qr.image} alt="QRIS pembayaran pesanan" />
          <p>Pindai QRIS dengan aplikasi pembayaran</p>
          <small>
            Berlaku {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, "0")}
          </small>
        </>
      ) : (
        <p>Kode kedaluwarsa. Tunggu konfirmasi kasir.</p>
      )}
    </div>
  );
}

export function CustomerDisplay({ channel }: { channel: string }) {
  const [sale, setSale] = useState<Sale | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const link = new BroadcastChannel(channel);
    let last = 0;
    link.onmessage = (e) => {
      last = Date.now();
      setSale(e.data);
    };
    link.postMessage("ready");
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - last > 6500) setSale(null);
    }, 500);
    return () => {
      clearInterval(timer);
      link.close();
    };
  }, [channel]);
  return (
    <main className="customer-display">

      {sale?.board ? <QueueBoard board={sale.board}/> : !sale ? (
        <section className="display-center">
          <h1>Selamat datang</h1>
          <p>Menunggu kasir.</p>
        </section>
      ) : sale.state === "paid" ? (
        <section className="display-center">
          <CircleCheck size={82} color="#138263" />
          <h1>Pembayaran diterima</h1>
          <strong>{formatRupiah(sale.total)}</strong>
          <p>Terima kasih sudah berbelanja.</p>
        </section>
      ) : (
        <QrisStage playlist={sale.playlist} promo={sale.promo}
          sale={sale.state==="qris"?{
            lines:sale.lines,total:sale.total,amount:sale.qr?.amount,
            cash:sale.qr?.cash,image:sale.qr?.image,sandbox:sale.qr?.sandbox,
            seconds:Math.max(0,Math.ceil(((sale.qr?.expires??0)-now)/1000))
          }:undefined}
        />
      )}
    </main>
  );
}
