"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ScanLine, ShoppingBag, Smartphone, Volume2 } from "lucide-react";
import type { Board } from "./queue-live";
import { isMediaUrl, readPromotion } from "../lib/queue-media";
import "./queue-board.css";

import { MotionLogo } from "./brand-opening";

export function Promotion({playlist,promo}:{playlist?:string[];promo?:string}){
 const items=(playlist?.length?playlist:[promo??""]).filter(item=>{
 const {src}=readPromotion(item)
 return !!src && (isMediaUrl(src)||!/^https?:/i.test(src))
 })
 return <Promo key={JSON.stringify(items)} items={items}/>
}
function Promo({ items }: { items: string[] }) {
  const [index, setIndex] = useState(0);
  const { src, repeats } = readPromotion(items[index] ?? "");
  const logo = !src;
  const [pass, replay] = useState(0);
  const video = isMediaUrl(src) && /\.(mp4|webm)$/i.test(src);
  const player = useRef<HTMLVideoElement>(null);
  const next = useCallback(() => {
    replay(0);
    setIndex((index + 1) % (items.length + 1));
  }, [index, items.length]);
  useEffect(() => {
    if (!items.length) return;
    if (video && !logo) {
      const el = player.current;
      let live = true;
      if (el && pass) el.currentTime = 0;
      el?.play()?.catch(() => {
        if (live) next();
      });
      return () => {
        live = false;
      };
    }
    const timer = setTimeout(next, logo ? 8000 : 16000);
    return () => clearTimeout(timer);
  }, [logo, pass, src, video, next, items.length]);
  return (
    <div className="qb-promo">
      {!src || logo ? (
        <MotionLogo queue />
      ) : video ? (
        <video
          key={index}
          ref={player}
          muted
          playsInline
          autoPlay
          src={src}
          onEnded={() => (pass < repeats ? replay(pass + 1) : next())}
          onError={next}
        />
      ) : isMediaUrl(src) ? (
        <img src={src} alt="Promosi toko" onError={next} />
      ) : (
        <Message text={src} />
      )}
    </div>
  );
}
function Clock() {
  const [label, set] = useState("");
  useEffect(() => {
    const format = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const refresh = () => set(format.format(new Date()) + " WIB");
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, []);
  return (
    <small style={{ display: "block", marginTop: "1em", color: "#526682" }}>
      {label}
    </small>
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

  const qr = url && code?.url === url ? code.src : null;
  return (
    <div
      className="qb"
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
                style={{
                  fontSize:
                    "min(" +
                    Math.min(15, 80 / current.number.length) +
                    "cqw,23cqh)",
                }}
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
      <div className="qb-side">
        <Promotion playlist={board.playlist} promo={board.promo} />
        <div className="qb-order">
          {qr && <img src={qr} alt="QR menu toko" />}
          <div>
            <strong>{qr ? "Pesan lewat HP" : board.store}</strong>
            <span>
              {qr ? (
                <>
                  <ScanLine size="1.2em" />
                  Pindai untuk memesan
                </>
              ) : (
                "Silakan pesan di kasir"
              )}
            </span>
            <Clock />
          </div>
        </div>
      </div>
    </div>
  );
}
