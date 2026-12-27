"use client";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ScanLine, ShoppingBag, Smartphone, Volume2 } from "lucide-react";
import type { Board } from "./queue-live";
import { isMediaUrl } from "../lib/queue-media";
import "./queue-board.css";

function Promo({ url, delay }: { url: string; delay: number }) {
  const [visible, show] = useState(false);
  const [failed, fail] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function toggle(next: boolean) {
      show(next);
      timer = setTimeout(() => toggle(!next), next ? 20000 : 15000);
    }
    timer = setTimeout(() => toggle(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  useEffect(() => {
    if (!visible || failed || !video.current) return;
    const el = video.current;
    const ctx = canvas.current?.getContext("2d");
    function paint() {
      if (el.readyState >= 2) ctx?.drawImage(el, 0, 0, 64, 36);
    }
    const timer = setInterval(paint, 150);
    el.addEventListener("loadeddata", paint);
    return () => {
      clearInterval(timer);
      el.removeEventListener("loadeddata", paint);
    };
  }, [visible, failed]);
  if (!visible || failed) return null;
  return (
    <div className="qb-promo">
      <canvas aria-hidden ref={canvas} width="64" height="36" />
      {/\.(mp4|webm)$/i.test(url) ? (
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          loop
          src={url}
          onError={() => fail(true)}
        />
      ) : (
        <img
          src={url}
          alt="Promosi toko"
          onLoad={(e) =>
            canvas.current
              ?.getContext("2d")
              ?.drawImage(e.currentTarget, 0, 0, 64, 36)
          }
          onError={() => fail(true)}
        />
      )}
    </div>
  );
}
function useRotation(length: number, limit: number) {
  const [index, set] = useState(0);
  const pages = Math.ceil(length / limit);
  useEffect(() => {
    set(0);
    if (pages < 2) return;
    const timer = setInterval(() => set((x) => (x + 1) % pages), 4800);
    return () => clearInterval(timer);
  }, [pages]);
  return pages ? index % pages : 0;
}
function Lane({ online, items }: { online: boolean; items: string[] }) {
  const page = useRotation(items.length, 3);
  const Icon = online ? Smartphone : ShoppingBag;
  return (
    <div className="qb-lane">
      <div className="qb-label">
        <Icon aria-hidden size="1.12em" />
        {online ? "Online" : "Di kasir"}
        <span>{items.length}</span>
      </div>
      <div className="qb-tickets" key={page}>
        {items.length ? (
          items.slice(page * 3, page * 3 + 3).map((n) => <b key={n}>{n}</b>)
        ) : (
          <small>Belum ada antrean</small>
        )}
      </div>
    </div>
  );
}
function Message({ text }: { text: string }) {
  const viewport = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    el.scrollTop = 0;
    const timer = setInterval(() => {
      if (el.scrollHeight <= el.clientHeight + 1) return;
      const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      const lines = Math.max(
        1,
        Math.floor(
          el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
        ),
      );
      el.scrollTop = end
        ? 0
        : el.scrollTop + lines * parseFloat(getComputedStyle(el).lineHeight);
    }, 5500);
    return () => clearInterval(timer);
  }, [text]);
  return (
    <div className="qb-message">
      <b>Promo toko</b>
      <p ref={viewport}>{text}</p>
    </div>
  );
}
export function QueueBoard({ board }: { board: Board }) {
  const [code, setCode] = useState<{ url: string; src: string }>();
  const url = board.slug
    ? (board.menuBase || "https://pos.omzetara.biz.id").replace(/\/+$/, "") +
      "/order/" +
      encodeURIComponent(board.slug)
    : "";
  useEffect(() => {
    let live = true;
    if (url)
      void QRCode.toDataURL(url, {
        width: 768,
        margin: 4,
        errorCorrectionLevel: "M",
        color: { dark: "#071b37", light: "#ffffff" },
      })
        .then((src) => {
          if (live) setCode({ url, src });
        })
        .catch(() => {
          if (live) setCode(undefined);
        });
    return () => {
      live = false;
    };
  }, [url]);
  const called = board.tickets
    .filter((t) => t.called)
    .sort((a, b) => Date.parse(b.called!) - Date.parse(a.called!));
  const current = called[0];
  const previous = called.slice(1);
  const historyPage = useRotation(previous.length, 3);
  const waiting = board.tickets.filter((t) => !t.called);
  const callKey = current ? current.number + "-" + current.called : "";
  const message =
    board.promo && !/^https?:/i.test(board.promo) ? board.promo : "";
  const qr = url && code?.url === url ? code.src : null;
  return (
    <div
      className={"qb" + (qr || message ? "" : " qb-wide")}
      onDoubleClick={() => {
        if (!document.fullscreenElement && document.fullscreenEnabled)
          void document.documentElement.requestFullscreen().catch(() => {});
      }}
    >
      <div className="qb-main">
        <div className="qb-focus" aria-live="polite" key={callKey}>
          {current ? (
            <>
              <div className="qb-now">
                <Volume2 size="1.25em" />
                Sedang dipanggil
              </div>
              <strong
                className="qb-number"
                style={
                  current.number.length > 5
                    ? { fontSize: "min(12vw,22vh)" }
                    : undefined
                }
              >
                {current.number}
              </strong>
              <div className="qb-instruction">Silakan menuju kasir</div>
              {previous.length > 0 && (
                <div className="qb-history">
                  Sebelumnya{" "}
                  <b>
                    {previous
                      .slice(historyPage * 3, historyPage * 3 + 3)
                      .map((t) => t.number)
                      .join(" · ")}
                  </b>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="qb-waves" aria-hidden>
                {[0, 1, 2, 3, 4].map((i) => (
                  <i key={i} style={{ animationDelay: i * 0.15 + "s" }} />
                ))}
              </div>
              <div className="qb-greeting">
                {waiting.length ? "Pesanan sedang diproses" : "Selamat datang"}
              </div>
              <strong className="qb-welcome">
                {waiting.length ? "Mohon tunggu" : board.store}
              </strong>
              <div className="qb-instruction">
                Nomor panggilan akan tampil di sini
              </div>
            </>
          )}
        </div>
        <div className="qb-waiting">
          {["K", "O"].map((s) => (
            <Lane
              key={s}
              online={s === "O"}
              items={waiting
                .filter((t) => t.number.startsWith(s))
                .map((t) => t.number)}
            />
          ))}
        </div>
      </div>
      {(qr || message) && (
        <div className="qb-side">
          {qr && (
            <div className="qb-order">
              <strong>Pesan lewat HP</strong>
              <img src={qr} alt="QR menu toko" />
              <span>
                <ScanLine size="1.24em" />
                Pindai untuk memesan
              </span>
            </div>
          )}
          {message && <Message text={message} />}
        </div>
      )}
      {isMediaUrl(board.promo) && (
        <Promo
          key={board.promo + callKey}
          url={board.promo}
          delay={current ? 15000 : 5000}
        />
      )}
    </div>
  );
}
