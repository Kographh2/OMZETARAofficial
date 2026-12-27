import { useEffect, useState } from "react";
import { Wrench, X } from "lucide-react";
import "./maintenance.css";

const titles = {
  scheduled: "Pemeliharaan terjadwal",
  working: "Pemeliharaan berlangsung",
  checking: "Pemeriksaan sistem",
};
type Notice = { status: keyof typeof titles; message: string; revision: string };

export function parseNotice(data: unknown): Notice | null {
  if (!data || typeof data !== "object") return null;
  const { app, exempt, status, message, revision } = data as Record<string, unknown>;
  if (app !== true || exempt !== false ||
      (status !== "scheduled" && status !== "working" && status !== "checking") ||
      typeof message !== "string" || typeof revision !== "string" || !revision.trim()) return null;
  return { status, message: message.trim(), revision };
}

export async function fetchNotice(accessToken: string | undefined, signal: AbortSignal) {
  const response = await fetch("https://www.omzetara.biz.id/api/maintenance", {
    credentials: "omit", cache: "no-store", redirect: "error", signal,
    headers: accessToken ? { Authorization: "Bearer " + accessToken } : undefined,
  });
  if (!response.ok) throw new Error("Status pemeliharaan tidak tersedia");
  return parseNotice(await response.json());
}

export function MaintenanceNotice({ accessToken }: { accessToken?: string }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    let stopped = false;
    let timer: number;
    let controller: AbortController;
    async function poll() {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const next = await fetchNotice(accessToken, controller.signal);
        if (!stopped) setNotice(next);
      } catch {
        // Pertahankan informasi terakhir saat koneksi terputus.
      } finally {
        window.clearTimeout(timeout);
        if (!stopped) timer = window.setTimeout(poll, 60000);
      }
    }
    setNotice(null);
    void poll();
    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [accessToken]);

  return notice && <Banner key={notice.revision} notice={notice} />;
}

function Banner({ notice }: { notice: Notice }) {
  const key = "omzetara.maintenance.hidden." + notice.revision;
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem(key) === "1"; }
    catch { return false; }
  });
  function toggle() {
    setHidden(!hidden);
    try {
      if (hidden) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, "1");
    } catch { /* Tetap bisa ditutup jika penyimpanan dinonaktifkan. */ }
  }
  return (
    <aside className="maintenance" data-hidden={hidden} aria-label="Pemeliharaan aplikasi">
      {!hidden && <Wrench size={17} aria-hidden />}
      <div role="status" aria-atomic="true">
        {!hidden && <><strong>{titles[notice.status]}</strong>{" "}
          {notice.message || "Transaksi tetap dapat diselesaikan."}</>}
      </div>
      <button type="button" aria-expanded={!hidden} onMouseDown={event => event.preventDefault()} onClick={toggle}>
        {hidden ? <><Wrench size={15} aria-hidden /> Info pemeliharaan</> :
          <>Sembunyikan <X size={16} aria-hidden /></>}
      </button>
    </aside>
  );
}
