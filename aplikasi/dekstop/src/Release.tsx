import { useEffect, useState, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { RealtimeClient } from "@supabase/realtime-js";
import { Bell, ArrowDownToLine, RefreshCw, X } from "lucide-react";
import { version } from "../package.json";

type News = {
  release: { version: string };
  notice: null | { status: string; version: string; notes: string; id: string };
  realtime: null | { url: string; key: string };
};
const endpoint = "https://omzetara.biz.id/api/app-news";
const windows = import.meta.env.MODE !== "tablet" && isTauri();
export function Release({
  blocked,
  compact = false,
}: {
  blocked: boolean;
  compact?: boolean;
}) {
  const [news, setNews] = useState<News>(),
    [open, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, report] = useState("");
  const [unread, mark] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const [reload, check] = useState(0);
  useEffect(() => {
    let alive = true,
      client: RealtimeClient | undefined,
      seq = 0;
    async function refresh() {
      const request = ++seq;
      try {
        const res = await fetch(endpoint, {
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw Error();
        const data: News = await res.json();
        if (!alive || request !== seq) return;
        setNews(data);
        report("");
        mark(
          Boolean(
            data.notice &&
            localStorage.getItem("seen-release") !== data.notice.id,
          ),
        );
        if (!client && data.realtime) {
          client = new RealtimeClient(
            data.realtime.url.replace(/^https:/, "wss:") + "/realtime/v1",
            { params: { apikey: data.realtime.key } },
          );
          client
            .channel("app-notices")
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: "platform_publications",
                filter: "kind=eq.release",
              },
              () => void refresh(),
            )
            .subscribe((status) => {
              if (status === "SUBSCRIBED") void refresh();
            });
        }
      } catch {
        if (alive && request === seq)
          report("Belum tersambung ke server pembaruan.");
      }
    }
    void refresh();
    const interval = setInterval(refresh, 60000);
    window.addEventListener("online", refresh);
    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener("online", refresh);
      client?.disconnect();
    };
  }, [reload]);
  useEffect(() => {
    if (unread && !blocked) show(true);
  }, [unread, blocked, news?.notice?.id]);
  useEffect(() => {
    if (open) panel.current?.showModal();
    else panel.current?.close();
  }, [open]);
  const latest = news?.release.version;
  const update =
    windows &&
    latest &&
    latest.localeCompare(version, "en", { numeric: true }) > 0;
  function close() {
    if (busy) return;
    if (news?.notice) localStorage.setItem("seen-release", news.notice.id);
    mark(false);
    show(false);
  }
  async function install() {
    if (!update || busy || blocked) return;
    setBusy(true);
    try {
      await invoke("install_release", { version: latest });
    } catch {
      report("Pemasangan gagal. Periksa jaringan atau hubungi Admin OMZETARA.");
      setBusy(false);
    }
  }
  return (
    <footer className={compact ? "release-bar release-compact" : "release-bar"}>
      <span>OMZETARA Kasir · {version}</span>
      <button onClick={() => show(true)}>
        <Bell size={15} />
        {unread ? "Baru · " : ""}
        {news?.notice?.status || "Pengumuman"}
      </button>
      <button
        onClick={() => {
          check((x) => x + 1);
          show(true);
        }}
      >
        {update ? <ArrowDownToLine size={16} /> : <RefreshCw size={14} />}
        {update ? "Perbarui ke " + latest : "Periksa versi"}
      </button>
      <dialog
        ref={panel}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-label="Pengumuman dan versi kasir"
        className="release-panel"
      >
        <button
          disabled={busy}
          aria-label="Tutup"
          style={{ float: "right" }}
          onClick={close}
        >
          <X size={18} />
        </button>
        <small>ADMIN OMZETARA</small>
        <h2>{news?.notice?.status || "Pembaruan aplikasi"}</h2>
        {news?.notice && (
          <>
            <strong>Versi {news.notice.version}</strong>
            <p>{news.notice.notes}</p>
          </>
        )}
        <p role="status">
          {error ||
            (latest
              ? windows
                ? update
                  ? "Versi Windows " + latest + " tersedia. Saat Anda memilih Pasang, kasir akan ditutup dan diperbarui secara otomatis."
                  : "Kasir sudah menggunakan versi terbaru."
                : "Rilis Windows terbaru · " + latest
              : "Memeriksa versi…")}
        </p>
        {update && (
          <button disabled={busy || blocked} onClick={install}>
            <ArrowDownToLine size={16} />
            {busy
              ? "Memeriksa dan memasang…"
              : blocked
                ? "Selesaikan transaksi dahulu"
                : "Pasang dan mulai ulang · " + latest}
          </button>
        )}
      </dialog>
    </footer>
  );
}
