import {BrandMotion,QueueBoard,type Board} from "../../../../src/components/queue-live";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Monitor, MonitorCheck, CircleCheck } from "lucide-react";
import logo from "../../../../public/brand/omzetara-wordmark.svg";
import { formatRupiah } from "../lib/format";

export type QrView = {
  paymentId: string;
  image: string;
  expires: number;
  amount: number;
  sandbox: boolean;
};
export type Sale = {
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
          <img src={qr.image} alt="QRIS pembayaran pesanan" />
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
      <header>
        <style>{".display-mark{animation:omzEnter .8s ease-out}@keyframes omzEnter{from{opacity:0;transform:translateY(8px)}}"}</style><img className="display-mark" width="190" src={logo} alt="OMZETARA" />
        <strong>{sale?.store}</strong>
      </header>
      {sale?.board ? <QueueBoard board={sale.board}/> : !sale || (!sale.lines.length && sale.state === "cart") ? (
        <section className="display-center">
          <h1>Selamat datang</h1>
          <p>Menunggu kasir.</p><BrandMotion promo/>
        </section>
      ) : sale.state === "paid" ? (
        <section className="display-center">
          <CircleCheck size={82} color="#138263" />
          <h1>Pembayaran diterima</h1>
          <strong>{formatRupiah(sale.total)}</strong>
          <p>Terima kasih sudah berbelanja.</p>
        </section>
      ) : (
        <div className="display-body">
          {sale.lines.length > 0 && (
            <section className="display-items">
              <h2>Belanja Anda</h2>
              {sale.lines.map((line, i) => (
                <div key={i}>
                  <span>
                    {line.count} × {line.name}
                  </span>
                  <strong>{formatRupiah(line.amount)}</strong>
                </div>
              ))}
            </section>
          )}
          <section className="display-summary">
            <p>{sale.state === "cart" ? "Subtotal" : "Total pembayaran"}</p>
            <h1>{formatRupiah(sale.qr?.amount ?? sale.total)}</h1>
            {sale.state === "qris" &&
              (sale.qr ? (
                <QrImage qr={sale.qr} now={now} />
              ) : (
                <p>Menunggu kasir</p>
              ))}
            {sale.state === "cash" && <p>Pembayaran tunai di kasir</p>}
          </section>
        </div>
      )}
    </main>
  );
}
