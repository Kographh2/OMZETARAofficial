"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { chime, PaymentSound } from "@/components/payment-sound";
import type { PublicOrderStatus } from "@/lib/storefront";

export function AutoRefresh({
  slug,
  token,
  status,
  initial,
  paid,
  orderId,
  paidAt,
  payment,
}: {
  slug: string;
  token: string;
  status: string;
  initial: PublicOrderStatus["queue"];
  paid: boolean;
  orderId: string;
  payment?: string;
  paidAt: string | null;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState(initial);
  const [enabled, set] = useState(false),
    [note, warn] = useState(""),
    [offline, fail] = useState(false);
  const event =
    status === "completed"
      ? "Pesanan selesai"
      : status === "cancelled"
        ? ""
        : queue?.finished
          ? "Antrean selesai"
          : queue?.called
            ? "Nomor " + queue.number + " dipanggil"
            : status === "ready"
              ? "Pesanan siap diambil"
              : "";
  const [pushActive, pushed] = useState(false);
  const [busy, wait] = useState(false);
  const [permission, permit] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const previous = useRef(event);
  const sounds = useRef(
    new Map<string, { at: number; result: Promise<boolean> }>(),
  );
  const ring = useCallback((kind: string) => {
    const last = sounds.current.get(kind);
    if (last && Date.now() - last.at < 30000) return last.result;
    const result = chime().then((ok) => {
      if (!ok) {
        sounds.current.delete(kind);
        warn("Ketuk Uji suara untuk mengizinkan nada Wastra OMZETARA.");
      }
      return ok;
    });
    sounds.current.set(kind, { at: Date.now(), result });
    return result;
  }, []);
  const paymentTone = useCallback(() => ring("paid"), [ring]);
  useEffect(() => {
    if (!navigator.serviceWorker) return;
    function receive(e: MessageEvent) {
      const m = e.data;
      if (
        m?.type !== "oz-order-sound" ||
        !e.ports[0] ||
        Date.now() >= m.until ||
        ![
          "paid",
          "called",
          "ready",
          "finished",
          "completed",
          "cancelled",
        ].includes(m.kind)
      )
        return;
      const port = e.ports[0];
      void ring(m.kind).then((ok) => port.postMessage(ok));
    }
    navigator.serviceWorker.addEventListener("message", receive);
    return () =>
      navigator.serviceWorker.removeEventListener("message", receive);
  }, [ring]);
  const done = status === "cancelled" || status === "completed";
  useEffect(() => {
    if (done) {
      setQueue(null);
      return;
    }
    let live = true,
      inFlight = false;
    async function tick() {
      if (inFlight) return;
      inFlight = true;
      try {
        const r = await fetch("/api/order-progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, token }),
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!live) return;
        fail(false);
        setQueue(data.queue);
        if (
          (payment !== undefined && data.payment !== payment) ||
          status !== data.status ||
          (!paid && data.paid)
        )
          router.refresh();
      } catch {
        if (live) fail(true);
      } finally {
        inFlight = false;
      }
    }
    const db = queue?.channel ? createBrowserSupabase() : null;
    const channel = db
      ?.channel("queue-" + queue?.channel)
      .on("broadcast", { event: "refresh" }, () => {
        if (live) void tick();
      })
      .subscribe();
    const timer = setInterval(tick, 4000);
    window.addEventListener("focus", tick);
    return () => {
      live = false;
      if (db && channel) void db.removeChannel(channel);
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [router, payment, done, status, paid, slug, token, queue?.channel]);
  useEffect(() => {
    if (event && previous.current !== event) {
      const kind =
        status === "completed"
          ? "completed"
          : queue?.finished
            ? "finished"
            : queue?.called
              ? "called"
              : "ready";
      const played = ring(kind);
      if (
        "Notification" in window &&
        Notification.permission === "granted" &&
        enabled &&
        !pushActive
      ) {
        void played
          .then(async (ok) => {
            const options = { body: event, ...(ok ? { silent: true } : {}) };
            if (navigator.serviceWorker?.controller) {
              const reg = await navigator.serviceWorker.ready;
              await reg.showNotification("OMZETARA", options);
            } else new Notification("OMZETARA", options);
          })
          .catch(() => warn("Pantau halaman ini untuk melihat pembaruan."));
      }
    }
    previous.current = event;
  }, [
    event,
    enabled,
    pushActive,
    queue?.called,
    queue?.finished,
    status,
    ring,
  ]);
  const register = useCallback(async () => {
    set(true);
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      warn("Notifikasi latar belakang tidak tersedia. Pantau halaman ini.");
      return;
    }
    wait(true);
    try {
      const res = await fetch("/api/customer-push", { cache: "no-store" });
      if (!res.ok) throw Error();
      const { key } = await res.json();
      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(reject, 10000)),
      ]);
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      const result = await fetch("/api/customer-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, token, subscription: sub.toJSON() }),
      });
      if (!result.ok) throw Error();
      pushed(true);
      warn(
        "Notifikasi aktif. Pesanan berikutnya di browser ini terhubung otomatis.",
      );
    } catch {
      warn(
        "Notifikasi latar belakang belum terhubung. Pantau halaman ini atau coba lagi.",
      );
    } finally {
      wait(false);
    }
  }, [slug, token]);
  useEffect(() => {
    if (done) return;
    const state =
      "Notification" in window ? Notification.permission : "unsupported";
    permit(state);
    try {
      set(localStorage.getItem("oz:order-alerts") === "yes");
    } catch {}
    if (state === "granted") void register();
    else if (state === "denied")
      warn("Notifikasi diblokir. Ubah izin situs di pengaturan browser.");
    else if (state === "unsupported")
      warn(
        "Notifikasi tidak tersedia di browser ini. Di iPhone, buka melalui layar utama.",
      );
  }, [register, done]);
  async function activate() {
    const sound = chime();
    const state =
      "Notification" in window
        ? Notification.permission === "default"
          ? await Notification.requestPermission().catch(
              () => "default" as const,
            )
          : Notification.permission
        : "unsupported";
    permit(state);
    if (await sound) {
      set(true);
      try {
        localStorage.setItem("oz:order-alerts", "yes");
      } catch {}
    }
    if (state === "granted") await register();
    else
      warn(
        state === "denied"
          ? "Izin diblokir. Buka pengaturan situs untuk mengubahnya."
          : "Pantau halaman ini untuk mendengar pemberitahuan.",
      );
  }
  return (
    <aside className="mb-4 rounded-lg border border-line bg-white p-5 text-sm leading-6">
      <PaymentSound
        id={orderId}
        paid={paid}
        paidAt={paidAt}
        play={paymentTone}
      />
      <div role="status">
        {queue && (
          <>
            <strong className="text-2xl">Antrean {queue.number}</strong>
            {!queue.called && !queue.finished && (
              <p>{queue.ahead} nomor online menunggu di depan Anda</p>
            )}
          </>
        )}
        {event && <p className="font-semibold text-accent">{event}</p>}
        {offline && <p>Menunggu koneksi. Status terakhir mungkin berubah.</p>}
      </div>
      {!done && (
        <>
          <p>
            {pushActive
              ? "Kami akan memberi tahu saat pembayaran diterima, antrean dipanggil, atau pesanan siap."
              : "Izinkan pemberitahuan sekali untuk mengikuti pesanan dari perangkat ini."}
          </p>
          <div className="my-3 flex flex-wrap items-center justify-between gap-2 border-y border-line py-3">
            <div>
              <strong>Nada Wastra OMZETARA</strong>
              <p className="text-xs text-muted">
                Biarkan halaman ini terbuka. Saat terkunci, suara mengikuti
                pengaturan HP.
              </p>
            </div>
            <button
              type="button"
              className="rounded border border-line px-3 py-2 font-medium"
              onClick={() =>
                void chime().then((ok) =>
                  warn(
                    ok
                      ? "Nada Wastra siap digunakan."
                      : "Periksa volume dan izin suara browser.",
                  ),
                )
              }
            >
              Uji suara
            </button>
          </div>
          {!pushActive && (
            <button
              type="button"
              disabled={busy}
              onClick={activate}
              className="my-2 rounded bg-ink px-3 py-2 text-white"
            >
              {busy
                ? "Menghubungkan…"
                : permission === "granted"
                  ? "Hubungkan kembali"
                  : permission === "default"
                    ? "Izinkan notifikasi & suara"
                    : enabled
                      ? "Periksa izin"
                      : "Aktifkan suara"}
            </button>
          )}
          <p role="status">{note}</p>
          <details>
            <summary className="cursor-pointer font-medium">
              Tambahkan ke layar utama
            </summary>
            <p>
              Android · Buka menu ⋮ Chrome lalu pilih Tambahkan ke layar utama.
              Pilih pintasan halaman ini jika tersedia.
            </p>
            <p>iPhone · Di Safari, ketuk Bagikan lalu Tambah ke Layar Utama.</p>
            <p>
              Simpan juga tautan status secara pribadi. Pintasan tidak menjamin
              pemberitahuan setelah halaman ditutup.
            </p>
          </details>
        </>
      )}
    </aside>
  );
}
