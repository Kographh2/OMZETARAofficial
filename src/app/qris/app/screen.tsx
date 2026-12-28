"use client";
import { QrisItems, type DisplayLine } from "@/components/qris-items";
import { Camera } from "@/components/qr-camera";
import { QueueBoard, type Board } from "@/components/queue-live";
import { chime } from "@/components/payment-sound";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CircleCheck, MonitorSmartphone } from "lucide-react";

type View = {
  scan?: { ticket: string; kind: "member" | "order" | "reward" };
  purpose?: "queue" | "qris";
  board?: Board;
  store: string;
  platform: "desktop" | "tablet";
  state: "idle" | "offline" | "review" | "paid" | "qris";
  image?: string;
  content?: string;
  expires?: string;
  amount?: number;
  lines?: DisplayLine[];
  total?: number;
  cash?: number;
  sandbox?: boolean;
};
export default function Screen({ platform }: { platform: View["platform"] }) {
  const [view, setView] = useState<View | null>(null);
  const [now, setNow] = useState(Date.now);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let stopped = false,
      last = 0,
      timer: ReturnType<typeof setTimeout>;
    const tick = setInterval(() => {
      setNow(Date.now());
      if (last && Date.now() - last > 8000) setOffline(true);
    }, 500);
    const hide = () => {
      if (document.hidden) setOffline(true);
    };
    document.addEventListener("visibilitychange", hide);
    let priorState: View["state"] | undefined;
    let previous = "",
      image = "";
    async function poll() {
      try {
        const r = await fetch("/api/monitor", {
          cache: "no-store",
          signal: AbortSignal.timeout?.(6500),
        });
        if (stopped) return;
        if (r.status === 401) {
          location.replace("/pairing/logincredential");
          return;
        }
        if (!r.ok) throw Error();
        const data: View = await r.json();
        if (data.platform !== platform) {
          location.replace(
            data.platform === "tablet"
              ? "/qris/app/tablet"
              : "/qris/app/dekstop",
          );
          return;
        }
        if (data.state === "qris") {
          if (
            !data.content ||
            !data.expires ||
            !Number.isSafeInteger(data.amount)
          )
            throw Error();
          if (previous !== data.content) {
            image = await QRCode.toDataURL(data.content, {
              width: 720,
              margin: 4,
              errorCorrectionLevel: "M",
            });
            previous = data.content;
          }
          data.image = image;
        } else {
          previous = "";
          image = "";
        }
        if (stopped) return;
        last = Date.now();
        setNow(last);
        setOffline(document.hidden || data.state === "offline");
        if (priorState === "qris" && data.state === "paid") void chime();
        priorState = data.state;
        setView(data);
      } catch {
        if (!stopped) setOffline(true);
      }
      if (!stopped) timer = setTimeout(poll, 2000);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [platform]);
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(view?.expires ?? "") - now) / 1000),
  );
  if (!offline && view?.state === "idle" && !view.scan && view.board)
    return (
      <main>
        <QueueBoard board={view.board} />
      </main>
    );
  return (
    <main className="flex min-h-dvh flex-col bg-white text-ink">
      <section
        aria-live="polite"
        className={view?.state==="qris" && seconds>0 && !offline ? "flex flex-1 items-center justify-center text-center" : "flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center"}
      >
        {offline ? (
          <h1>Koneksi terputus. Menghubungkan kembali...</h1>
        ) : !view ? (
          <p>Menghubungkan layar...</p>
        ) : view.scan ? (
          <>
            <h1 className="text-xl font-bold">
              Pindai QR{" "}
              {view.scan.kind === "member"
                ? "anggota"
                : view.scan.kind === "order"
                  ? "pesanan"
                  : "hadiah"}
            </h1>
            <Camera
              key={view.scan.ticket}
              front
              read={async (value) => {
                const kind = view.scan!.kind;
                if (
                  !(
                    kind === "order"
                      ? /^OMZ:ORDER:[A-Za-z0-9/_-]{1,100}$/
                      : kind === "member"
                        ? /^P[A-F0-9]{11}$/
                        : /^R[A-F0-9]{11}$/
                  ).test(value)
                )
                  return false;
                return (
                  await fetch("/api/monitor", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ticket: view.scan!.ticket, value }),
                  })
                ).ok;
              }}
            />
          </>
        ) : view.state === "paid" ? (
          <>
            <CircleCheck size={80} className="text-ink" />
            <h1 className="text-3xl font-semibold">Pembayaran diterima</h1>
            <p>Terima kasih sudah berbelanja.</p>
          </>
        ) : view.state === "idle" && view.purpose === "queue" ? (
          <p>Menunggu antrean aktif dari kasir.</p>
        ) : view.state === "idle" ? (
          <>
            <MonitorSmartphone size={56} className="text-accent" />
            <h1 className="text-2xl font-semibold">Layar terhubung</h1>
            <p className="text-muted">
              QRIS akan tampil saat kasir memulai pembayaran.
            </p>
          </>
        ) : view.state === "qris" && seconds > 0 ? (
          <div className="omz-pair">
            {!!view.lines?.length && view.total!=null && view.amount!=null && <QrisItems lines={view.lines} total={view.total} due={view.amount} cash={view.cash}/>}
            <div className="omz-code">
            <p>Bayar dengan QRIS</p>
            <h1 className="text-4xl font-bold">
              Rp {view.amount?.toLocaleString("id-ID")}
            </h1>
            {view.sandbox && (
              <strong className="bg-amber-100 px-3 py-2 text-amber-900">
                SANDBOX · Jangan bayar dengan uang asli
              </strong>
            )}
            <img
              src={view.image}
              width={720}
              alt="QRIS pembayaran"
            />
            <p>Pindai QRIS dengan aplikasi pembayaran</p>
            <small className="text-muted">
              Berlaku {Math.floor(seconds / 60)}:
              {String(seconds % 60).padStart(2, "0")}
            </small>
          </div></div>
        ) : (
          <h1>Periksa status dengan kasir. Jangan bayar ulang.</h1>
        )}
      </section>
    </main>
  );
}
