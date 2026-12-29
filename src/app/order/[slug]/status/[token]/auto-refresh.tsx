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
      void chime().then((ok) => {
        if (!ok)
          warn("Suara dibatasi browser. Ketuk tombol untuk mengaktifkannya.");
      });
      if (
        "Notification" in window &&
        Notification.permission === "granted" &&
        enabled &&
        !pushActive
      ) {
        if (navigator.serviceWorker?.controller)
          void navigator.serviceWorker.ready
            .then((r) => r.showNotification("OMZETARA", { body: event }))
            .catch(() => {});
        else
          try {
            new Notification("OMZETARA", { body: event });
          } catch {
            warn("Pantau halaman ini untuk melihat pembaruan.");
          }
      }
    }
    previous.current = event;
  }, [event, enabled, pushActive]);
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
      <PaymentSound id={orderId} paid={paid} paidAt={paidAt} />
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
                      ? "Uji suara"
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
