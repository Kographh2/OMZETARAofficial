import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, MonitorSmartphone, X } from "lucide-react";
import QRCode from "qrcode";
import { apiRequest, ApiError } from "../lib/api/client";

type Session = { id: string; state: "waiting" | "paired"; expires: string };
type Ticket = Session & { challenge: string; code: string };
const login = "https://product.omzetara.biz.id/pairing/logincredential";

export function useMonitorPairing(
  token: string,
  tenantId: string,
  payment: string | null,
  wired: ReactNode,
) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ticket, setTicket] = useState<{ image: string; code: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [time, setTime] = useState(Date.now);
  const revision = useRef(0);
  const id = session?.id;
  const paired = session?.state === "paired";
  const credentials = useRef({ token, tenantId });
  credentials.current = { token, tenantId };
  const request = <T,>(body: unknown) =>
    apiRequest<T>("/v1/monitors", {
      method: "POST",
      ...credentials.current,
      body,
      timeoutMs: 9000,
    });

  async function start() {
    setBusy(true);
    setError("");
    setTicket(null);
    setSession(null);
    try {
      const result = await request<Ticket>({ action: "start" });
      const image = await QRCode.toDataURL(login + "#" + result.challenge, {
        width: 480,
        margin: 3,
      });
      setTime(Date.now());
      setSession({
        id: result.id,
        state: result.state,
        expires: result.expires,
      });
      setTicket({ image, code: result.code });
    } catch (e) {
      setError(e instanceof Error ? e.message : "QR belum tersedia.");
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    setSession(null);
    setTicket(null);
    setError("");
    dialog.current?.close();
    if (id) await request({ action: "stop", id }).catch(() => undefined);
  }
  useEffect(() => {
    if (!tenantId || !token) {
      setSession(null);
      setTicket(null);
      dialog.current?.close();
      setError("");
    }
  }, [tenantId, token]);
  useEffect(() => {
    if (!id || !token || !tenantId) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        const data = await request<Session>({
          action: "sync",
          id,
          payment,
          revision: ++revision.current,
        });
        if (disposed) return;
        setError("");
        if (data.state === "paired") {
          setTicket(null);
          setSession(data);
        }
      } catch (e) {
        if (disposed) return;
        if (e instanceof ApiError && [401, 403, 410].includes(e.status)) {
          setSession(null);
          setTicket(null);
          setError(e.message);
          return;
        }
        setError("Koneksi layar terganggu. Mencoba kembali...");
      }
      timer = setTimeout(sync, paired ? 5000 : 2000);
    }
    timer = setTimeout(sync, 0);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [id, token, tenantId, payment, paired]);
  useEffect(() => {
    if (!ticket) return;
    const t = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticket]);
  const remaining = session
    ? Math.max(0, Math.ceil((Date.parse(session.expires) - time) / 1000))
    : 0;
  const button = (
    <button
      type="button"
      className="btn btn-secondary monitor-toggle"
      aria-haspopup="dialog"
      aria-pressed={paired && !error}
      onClick={() => {
        dialog.current?.showModal();
        if (!session && !busy) void start();
      }}
    >
      <MonitorSmartphone size={18} />
      Monitor 2{error ? " · Periksa" : paired ? " · Terhubung" : ""}
    </button>
  );
  const popup = (
    <dialog
      ref={dialog}
      aria-labelledby="monitor-title"
      className="pair-dialog"
    >
      <button
        className="pair-close"
        aria-label="Tutup"
        onClick={() => dialog.current?.close()}
      >
        <X size={20} />
      </button>
      <h2 id="monitor-title">Monitor 2</h2>
      {error && <p role="alert">{error}</p>}
      {busy ? (
        <p role="status">Menyiapkan QR...</p>
      ) : paired ? (
        <div role="status">
          <CheckCircle2 size={52} color="#138263" />
          <h3>Layar terhubung</h3>
          <p>QRIS akan muncul di HP atau tablet saat pembayaran.</p>
        </div>
      ) : ticket && remaining > 0 ? (
        <>
          <p>
            Pindai QR dengan kamera HP atau tablet, lalu masukkan kode di bawah
            ini.
          </p>
          <img
            src={ticket.image}
            width="224"
            height="224"
            alt="QR pairing layar pelanggan"
          />
          <strong className="pair-code">{ticket.code}</strong>
          <p>
            Kode sekali pakai · {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </p>
        </>
      ) : (
        <p>Gunakan QR baru untuk menghubungkan layar.</p>
      )}
      {!busy && !paired && (
        <button className="btn btn-secondary" onClick={start}>
          Buat QR baru
        </button>
      )}
      {session && (
        <button className="btn btn-secondary" onClick={stop}>
          {paired ? "Putuskan layar" : "Batalkan pairing"}
        </button>
      )}
      {wired && <div className="pair-wired">{wired}</div>}
    </dialog>
  );
  return { button, popup, stop };
}
