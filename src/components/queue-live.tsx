"use client";
import { useEffect, useRef, useState } from "react";
import {MotionLogo} from "./brand-opening"
import mark from "../../public/brand/omzetara-wordmark.svg";
import QRCode from "qrcode";

type Ticket = {
  id: string;
  number: string;
  order: string;
  called: string | null;
  status: string;
};
export type Board = {
  store: string;
  slug: string | null;
  menuBase?: string;
  promo: string;
  tickets: Ticket[];
};
type Action = "read" | "call" | "finish";
export function useQueue(
  scope: string,
  request: (action: Action, id: string | null) => Promise<Board | null>,
) {
  const [board, set] = useState<Board | null>(null),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  const current = useRef(request);
  current.current = request;
  const writing = useRef(false);
  const seq = useRef(0);
  async function update(action: Action = "read", id: string | null = null) {
    if (writing.current) return;
    writing.current = action !== "read";
    const version = ++seq.current;
    if (action !== "read") lock(true);
    try {
      const next = await current.current(action, id);
      if (version !== seq.current) return;
      set(next);
      warn("");
      if (action === "call" && next) {
        const ticket = next.tickets.find((t) => t.id === id);
        if (!ticket) return;
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
          warn("Suara perangkat tidak tersedia. Nomor tampil di layar.");
          return;
        }
        const phrase = new SpeechSynthesisUtterance(
          "Nomor antrean " +
            (ticket.number.startsWith("O") ? "online, O" : "kasir, K") +
            ", " +
            ticket.number.slice(1) +
            ". Silakan menuju kasir.",
        );
        phrase.lang = "id-ID";
        phrase.rate = 0.91;
        phrase.onerror = () =>
          warn(
            "Suara gagal diputar. Periksa suara bahasa Indonesia perangkat.",
          );
        speechSynthesis.cancel();
        speechSynthesis.speak(phrase);
      }
    } catch {
      if (seq.current === version) {
        if (action === "read") set(null);
        warn("Antrean gagal diperbarui. Coba lagi.");
      }
    } finally {
      if (action !== "read") {
        writing.current = false;
        lock(false);
      }
    }
  }
  useEffect(() => {
    writing.current = false;
    set(null);
    warn("");
    lock(false);
    if (!scope) return;
    let live = true,
      timer: number;
    const poll = async () => {
      await update();
      if (live) timer = window.setTimeout(poll, 4000);
    };
    void poll();
    return () => {
      live = false;
      seq.current++;
      clearTimeout(timer);
    };
  }, [scope]);
  return { board, error, busy, update };
}

export function BrandMotion({ promo = false }: { promo?: boolean }) {
  const [qr, image] = useState("");
  useEffect(() => {
    if (promo)
      void QRCode.toDataURL("https://omzetara.biz.id/", {
        width: 240,
        margin: 3,
      }).then(image);
  }, [promo]);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        color: "#10234b",
        background: "white",
        padding: 8,
        borderRadius: 10,
      }}
    >
      <style>
        {
          "@keyframes omzRise{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:none}}@media(prefers-reduced-motion:no-preference){.omz-word{animation:omzRise .75s ease-out both}}"
        }
      </style>
      <div className="omz-word">
        <img
          style={{ width: 146, maxWidth: "40vw" }}
          src={typeof mark === "string" ? mark : (mark as { src: string }).src}
          alt="OMZETARA"
        />
        {promo && <small style={{ display: "block" }}>omzetara.biz.id</small>}
      </div>
      {promo && qr && (
        <img
          src={qr}
          alt="QR situs resmi OMZETARA"
          style={{ width: 94, height: 94 }}
        />
      )}
    </div>
  );
}
function MediaPromo({ url, call }: { url: string; call?: string | null }) {
  const [active, set] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    set(false);
    fail(false);
    if (
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+\.(png|jpe?g|webp|mp4|webm)$/i.test(
        url,
      )
    )
      return;
    let timer: ReturnType<typeof setTimeout>;
    function rotate(show: boolean) {
      set(show);
      timer = setTimeout(() => rotate(!show), show ? 20000 : 15000);
    }
    timer = setTimeout(() => rotate(true), call ? 15000 : 5000);
    return () => clearTimeout(timer);
  }, [url, call]);
  if (!active || failed) return null;
  const style = {
    height: "80vh",
    width: "100%",
    objectFit: "contain" as const,
  };
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10,
        background: "white",
        padding: 8,
      }}
    >
      {/\.(mp4|webm)$/i.test(url) ? (
        <video
          src={url}
          autoPlay
          muted
          playsInline
          loop
          style={style}
          onError={() => fail(true)}
        />
      ) : (
        <img
          src={url}
          alt="Promosi toko"
          style={style}
          onError={() => fail(true)}
        />
      )}
      <BrandMotion promo />
    </div>
  );
}
export function QueueBoard({ board }: { board: Board }) {
  const [qr, set] = useState("");
  useEffect(() => {
    let live = true;
    set("");
    if (board.slug)
      void QRCode.toDataURL(
        (board.menuBase || "https://pos.omzetara.biz.id") +
          "/order/" +
          encodeURIComponent(board.slug),
        { width: 360, margin: 2 },
      )
        .then((url) => {
          if (live) set(url);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [board.slug, board.menuBase]);
  const called = board.tickets.filter((t) => t.called);
  return (
    <div
      style={{
        background: "#f5f7fb",
        color: "#10234b",
        fontFamily: "system-ui",
        padding: "3vw",
        width: "100%",
        height: "100%",
        overflow: "auto",
        boxSizing: "border-box",
        fontSize: "clamp(15px,2vw,36px)",
      }}
    >
      <MediaPromo url={board.promo} call={called[0]?.called} />
      <strong>{board.store}</strong>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "3vw",
          margin: "2vw 0",
        }}
      >
        <div
          style={{ flex: "2 1 310px", minWidth: 0, overflowWrap: "anywhere" }}
        >
          <div
            style={{
              background: "#10234b",
              color: "white",
              padding: "2vw",
              borderRadius: 16,
            }}
          >
            Sedang dipanggil
            <div
              aria-live="polite"
              style={{ fontWeight: 750, fontSize: "10vw", lineHeight: 1.2 }}
            >
              {called[0]?.number || <div style={{maxWidth:"min(100%,48vh)",margin:"8px auto 0"}}><MotionLogo queue/></div>}
            </div>
            {called.length > 1 && (
              <small>
                Sudah dipanggil ·{" "}
                {called
                  .slice(1)
                  .map((t) => t.number)
                  .join(" · ")}
              </small>
            )}
          </div>
          {["K", "O"].map((l) => (
            <div key={l} style={{ marginTop: "2vw" }}>
              {l === "K" ? "Menunggu di kasir" : "Menunggu online"}
              <div
                style={{ fontSize: "clamp(19px,2.6vw,60px)", fontWeight: 650 }}
              >
                {board.tickets
                  .filter((t) => !t.called && t.number.startsWith(l))
                  .map((t) => t.number)
                  .join(" · ") || "—"}
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            flex: "1 1 190px",
            minWidth: 0,
            textAlign: "center",
            background: "white",
            borderRadius: 16,
            padding: "2vw",
            overflowWrap: "anywhere",
          }}
        >
          {qr && (
            <>
              <img
                src={qr}
                style={{ width: "100%", maxWidth: "32vh", margin: "auto" }}
                alt="QR menu toko"
              />
              <div>Pindai untuk memesan</div>
            </>
          )}
          <p style={{ marginTop: "2vw", fontWeight: 600 }}>
            {(!board.promo?.startsWith("https://") && board.promo) ||
              "Selamat datang di " + board.store}
          </p>
        </div>
      </div>
      <BrandMotion promo />
    </div>
  );
}

const button = {
  border: "1px solid #d6ddea",
  background: "white",
  padding: "8px 12px",
  borderRadius: 8,
  color: "#10234b",
  fontWeight: 600,
  cursor: "pointer",
};
export function QueuePanel({
  queue,
  screenUrl,
}: {
  queue: ReturnType<typeof useQueue>;
  screenUrl?: string;
}) {
  const { board, busy, error, update } = queue;
  const dialog = useRef<HTMLDialogElement>(null);
  if (!board) return null;
  return (
    <>
      <button
        type="button"
        style={button}
        onClick={() => dialog.current?.showModal()}
      >
        Antrean · {board.tickets.length}
      </button>
      <dialog
        ref={dialog}
        style={{
          margin: "auto",
          width: "min(620px,94vw)",
          maxHeight: "85vh",
          padding: 22,
          borderRadius: 16,
          background: "white",
          color: "#10234b",
          border: "1px solid #d6ddea",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <strong>Antrean · Beta</strong>
          <button style={button} onClick={() => dialog.current?.close()}>
            Tutup
          </button>
        </div>
        {screenUrl ? (
          <a
            style={{ ...button, display: "inline-block" }}
            href={screenUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buka layar pelanggan
          </a>
        ) : (
          <p>
            Pilih Monitor 2 · Antrean untuk menghubungkan TV atau monitor kabel.
          </p>
        )}
        <p style={{ margin: "12px 0", fontSize: 14 }}>
          Panggilan memakai suara perangkat. Selesai antrean hanya menghapus
          nomor dari layar. Status pesanan dan pembayaran diubah terpisah.
        </p>
        {error && <p role="alert">{error}</p>}
        {["K", "O"].map((l) => {
          const rows = board.tickets.filter((t) => t.number.startsWith(l));
          return (
            <div style={{ marginTop: 18 }} key={l}>
              <b>
                {l === "K" ? "Langsung · kasir ini" : "Online · seluruh toko"}
              </b>
              {!rows.length && <p>Belum ada antrean.</p>}
              {rows.map((t) => (
                <div
                  key={t.id}
                  style={{
                    borderTop: "1px solid #ddd",
                    padding: "10px 0",
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <strong>{t.number}</strong>
                  <small style={{ flex: 1 }}>
                    {t.order} {t.status === "ready" ? "· Siap" : ""}
                  </small>
                  <button
                    style={button}
                    disabled={busy}
                    onClick={() => update("call", t.id)}
                  >
                    {t.called ? "Ulangi" : "Panggil"}
                  </button>
                  {t.called && (
                    <button
                      style={button}
                      disabled={busy}
                      onClick={() => update("finish", t.id)}
                    >
                      Selesai antrean
                    </button>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </dialog>
    </>
  );
}
