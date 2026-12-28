import { useEffect, useState, useRef } from "react";
import "./update.css";
import {progressInfo,type Transfer} from "./updateProgress";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { RealtimeClient } from "@supabase/realtime-js";
import { Bell, ArrowDownToLine, X } from "lucide-react";
import { version } from "../package.json";

type News = {
  release: { version: string };
  notice: null | { status: string; version: string; notes: string; id: string };
  realtime: null | { url: string; key: string };
};
const site = "https://www.omzetara.biz.id";
async function fetchRelease(path: string, signal: AbortSignal): Promise<News> {
  const response = await fetch(site + path, { cache: "no-store", signal });
  if (!response.ok) throw Error();
  const json = await response.json();
  const release = path === "/api/app-news" ? json?.release : json;
  if (
    typeof release?.version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(release.version)
  )
    throw Error();
  return path === "/api/app-news"
    ? json
    : { release: { version: release.version }, notice: null, realtime: null };
}
const windows = import.meta.env.MODE !== "tablet" && isTauri();
export function Release({
  blocked,
  request=0,
  compact = false,
}: {
  blocked: boolean;
  request?:number;
  compact?: boolean;
}) {
  const [news, setNews] = useState<News>(),
    [open, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, report] = useState("");
  const [transfer,setTransfer]=useState<Transfer>(["check",0,null])
  const [failed,setFailed]=useState(false)
  const info=progressInfo(transfer)
  const [unread, mark] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const [reload, check] = useState(0);
  useEffect(()=>{if(request){check(x=>x+1);show(true)}},[request]);
  useEffect(() => {
    let alive = true,
      client: RealtimeClient | undefined,
      seq = 0;
    let pending: AbortController | undefined;
    async function refresh() {
      const request = ++seq;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const timer = setTimeout(() => controller.abort(), 12000);
      let data: News;
      try {
        try {
          data = await fetchRelease("/api/app-news", controller.signal);
        } catch {
          if (!alive || request !== seq) return;
          clearTimeout(timer);
          const fallback = new AbortController();
          pending = fallback;
          const limit = setTimeout(() => fallback.abort(), 9000);
          try {
            const manifest = await fetchRelease(
              "/downloads/latest.json",
              fallback.signal,
            );
            if (alive && request === seq) {
              setNews((old) => ({ ...manifest, notice: old?.notice ?? null }));
              report("");
            }
          } finally {
            clearTimeout(limit);
          }
          return;
        }
      } catch {
        if (alive && request === seq)
          report(
            "Versi belum bisa diperiksa. Periksa internet lalu coba lagi.",
          );
        return;
      } finally {
        clearTimeout(timer);
      }
      if (!alive || request !== seq) return;
      setNews(data);
      report("");
      try {
        mark(
          Boolean(
            data.notice &&
            localStorage.getItem("seen-release") !== data.notice.id,
          ),
        );
      } catch {
        mark(Boolean(data.notice));
      }
      try {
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
        // Keep the successful version check and use polling if realtime is unavailable.
        client?.disconnect();
        client = undefined;
      }
    }
    void refresh();
    const interval = setInterval(refresh, 60000);
    window.addEventListener("online", refresh);
    return () => {
      alive = false;
      pending?.abort();
      clearInterval(interval);
      window.removeEventListener("online", refresh);
      client?.disconnect();
    };
  }, [reload]);
  useEffect(() => {
    if (!unread || blocked) return;
    const showNotice = () => show(true);
    if (!document.documentElement.matches(".omz-boot,.omz-opening")) {
      showNotice();
      return;
    }
    window.addEventListener("omz-intro-complete", showNotice);
    return () => window.removeEventListener("omz-intro-complete", showNotice);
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
    try {
      if (news?.notice) localStorage.setItem("seen-release", news.notice.id);
    } catch {
      /* Storage unavailable */
    }
    mark(false);
    show(false);
  }
  async function install() {
    if (!update || busy || blocked) return;
    setBusy(true);
    setFailed(false);report("");setTransfer(["check",0,null])
    const progress=new Channel<Transfer>()
    progress.onmessage=setTransfer
    try {
      await invoke("install_release", { version: latest, progress });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <>
      {update && (
        <footer
          className={compact ? "release-bar release-compact" : "release-bar"}
        >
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
            <ArrowDownToLine size={16} />
            Perbarui ke {latest}
          </button>
        </footer>
      )}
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
        <div className="release-version"><span>Versi terpasang</span><strong>v{version}</strong></div>
        {busy ? <section className="release-progress">
          <div aria-live="polite"><strong>{info.title}</strong>{info.percent!==null&&<b>{info.percent}%</b>}</div>
          <progress aria-label="Progres unduhan" max={100} value={info.percent??undefined}/>
          <div>{info.detail}</div>
        </section> : failed?<p role="alert">Pembaruan gagal. Periksa koneksi dan coba pasang kembali.</p>:<p role="status">
          {error ||
            (latest
              ? windows
                ? update
                  ? "Versi Windows " +
                    latest +
                    " tersedia. Saat Anda memilih Pasang, kasir akan ditutup dan diperbarui secara otomatis."
                  : "Kasir sudah menggunakan versi terbaru."
                : "Rilis Windows terbaru · " + latest
              : "Memeriksa versi…")}
        </p>}
        {error && !busy && !failed && (
          <button
            disabled={busy}
            onClick={() => {
              report("");
              check((x) => x + 1);
            }}
          >
            Coba lagi
          </button>
        )}
        {update && !busy && (
          <button className="release-install" disabled={blocked} onClick={install}>
            <ArrowDownToLine size={16} />
            {blocked
                ? "Selesaikan transaksi dahulu"
                : (failed?"Coba pasang ulang · ":"Pasang dan mulai ulang · ") + latest}
          </button>
        )}
      </dialog>
    </>
  );
}
