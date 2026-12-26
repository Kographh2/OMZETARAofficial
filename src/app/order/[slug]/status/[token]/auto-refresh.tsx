"use client";

import { useEffect, useRef, useState } from "react";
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
  paidAt,payment,
}: {
  slug: string;
  token: string;
  status: string;
  initial: PublicOrderStatus["queue"];
  paid: boolean;
  orderId: string;
  payment?:string;paidAt: string | null;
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
        if ((payment!==undefined&&data.payment!==payment)||status !== data.status || (!paid && data.paid)) router.refresh();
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
  }, [router,payment, done, status, paid, slug, token, queue?.channel]);
  useEffect(() => {
    if (event && previous.current !== event) {
      void chime().then((ok) => {
        if (!ok)
          warn("Suara dibatasi browser. Ketuk tombol untuk mengaktifkannya.");
      });
      if (
        "Notification" in window &&
        Notification.permission === "granted" &&
        enabled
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
  }, [event, enabled]);
  async function activate() {
    const sound = chime();
    if ("Notification" in window && Notification.permission === "default")
      await Notification.requestPermission().catch(() => {});
    const ok = await sound;
    set(ok);
    warn(
      !ok
        ? "Suara diblokir browser. Periksa izin situs."
        : "Notification" in window && Notification.permission === "granted"
          ? "Notifikasi aktif selama halaman berjalan."
          : "Suara aktif. Notifikasi sistem tidak diizinkan atau tidak tersedia.",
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
            Pantau halaman ini hingga pesanan siap. Suara dan pemberitahuan
            memerlukan halaman tetap berjalan. Browser dapat menjeda pembaruan
            di latar belakang.
          </p>
          <button
            onClick={activate}
            className="my-2 rounded bg-ink px-3 py-2 text-white"
          >
            {enabled ? "Uji suara" : "Aktifkan suara & notifikasi"}
          </button>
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
