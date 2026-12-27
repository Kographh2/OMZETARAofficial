"use client";
import { useEffect, useRef, useState } from "react";
export {QueueBoard} from "./queue-board";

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
  playlist?: string[];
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
