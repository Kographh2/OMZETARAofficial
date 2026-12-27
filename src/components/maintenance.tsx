"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { RefreshCw, Check, Clock3, Wrench, ClipboardCheck } from "lucide-react";
import {
  blocked,
  isWebPage,
  maintenanceSchema,
  statusTime,
  stages,
  type Maintenance,
} from "@/lib/maintenance";
import { MotionLogo } from "./brand-opening";
import { signOutAction } from "@/app/auth-actions";

async function latest() {
  const res = await fetch("/api/maintenance", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error();
  return maintenanceSchema.parse(await res.json());
}

export function MaintenanceWatch() {
  const path = usePathname();
  useEffect(() => {
    if (!isWebPage(path)) return;
    let live = true;
    async function check() {
      if (document.hidden || document.getElementById("service-status")) return;
      try {
        const state = await latest();
        if (live && blocked(state)) window.location.reload();
      } catch {
        /* Keep the page usable while offline. */
      }
    }
    const timer = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [path]);
  return null;
}

const steps = [
  ["scheduled", Clock3],
  ["working", Wrench],
  ["checking", ClipboardCheck],
] as const;
export function StatusPage({
  initial,
  signedIn,
}: {
  initial: Maintenance | null;
  signedIn: boolean;
}) {
  const [state, setState] = useState(initial);
  const [failed, fail] = useState(!initial);
  const [busy, setBusy] = useState(false);
  const [attempt, check] = useState(0);
  const [direct, setDirect] = useState(false);
  useEffect(() => {
    const explicit =
      window.location.pathname.replace(/\/$/, "") === "/maintenance";
    setDirect(explicit);
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        setBusy(true);
        const next = await latest();
        if (!live) return;
        if (!explicit && !blocked(next)) {
          window.location.reload();
          return;
        }
        setState(next);
        fail(false);
      } catch {
        if (live) fail(true);
      } finally {
        if (live) {
          setBusy(false);
          timer = setTimeout(poll, 30000);
        }
      }
    }
    if (attempt || !initial) void poll();
    else timer = setTimeout(poll, 30000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [attempt, initial]);
  const active = state?.web || state?.app;
  const current = steps.findIndex(([step]) => step === state?.status);
  return (
    <main
      id="service-status"
      className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink"
    >
      <section className="w-full max-w-xl">
        <MotionLogo className="mb-8 w-40" />
        <div aria-live="polite">
          <p className="mb-3 text-sm font-medium text-accent">
            {state?.web
              ? "Layanan web"
              : state?.app
                ? "Aplikasi kasir"
                : "Status layanan"}
          </p>
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {!state
              ? "Status belum tersedia"
              : active
                ? "Sedang dalam pemeliharaan"
                : "Layanan kembali tersedia"}
          </h1>
          <p className="mt-4 whitespace-pre-wrap break-words text-base leading-7 text-muted">
            {state?.message ||
              (!state
                ? "Kami belum bisa memeriksa kondisi layanan."
                : state.web
                  ? "Kami sedang memperbarui layanan web OMZETARA. Terima kasih sudah menunggu."
                  : state.app
                    ? "Kasir tetap dapat melayani transaksi. Pemberitahuan bisa disembunyikan di aplikasi."
                    : "Tidak ada pemeliharaan yang aktif saat ini.")}
          </p>
          {active && (
            <div className="mt-7 rounded-xl border border-line bg-white px-5 py-2">
              <ol className="divide-y divide-line">
                {steps.map(([id, Icon], i) => (
                  <li
                    key={id}
                    aria-current={current === i ? "step" : undefined}
                    className={
                      "flex items-center gap-3 py-4 text-sm " +
                      (current === i
                        ? "font-semibold text-accent"
                        : "text-muted")
                    }
                  >
                    {i < current ? <Check size={19} /> : <Icon size={19} />}{" "}
                    <div className="min-w-0 flex-1">
                      {stages[id]}
                      {state?.steps?.[id] && (
                        <div className="mt-1 text-xs font-normal text-muted">
                          {current !== i && (
                            <p className="whitespace-pre-wrap break-words leading-5">
                              {state.steps[id].message}
                            </p>
                          )}
                          {statusTime(state.steps[id].at)}
                        </div>
                      )}
                    </div>
                    {current === i && (
                      <span className="ml-auto text-xs">Saat ini</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a
            href="/status"
            className="text-sm font-medium text-accent underline"
          >
            Status & berita OMZETARA
          </a>
          <button
            disabled={busy}
            onClick={() => check((n) => n + 1)}
            className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} />
            Periksa status
          </button>
          {state?.exempt ? (
            <a className="text-sm underline" href="/super-admin/maintenance">
              Kelola pemeliharaan
            </a>
          ) : signedIn ? (
            direct ? (
              <form action={signOutAction}>
                <button className="text-sm underline">
                  Keluar dan ganti akun
                </button>
              </form>
            ) : (
              <a className="text-sm underline" href="/maintenance">
                Opsi akun
              </a>
            )
          ) : (
            <a href="/login" className="text-sm underline">
              Masuk sebagai Admin OMZETARA
            </a>
          )}
          {state && !state.web && (
            <Link prefetch={false} href="/" className="text-sm underline">
              Buka beranda
            </Link>
          )}
        </div>
        <p className="mt-5 text-xs leading-5 text-muted" role="status">
          {failed
            ? "Pemeriksaan gagal. Kami akan mencoba lagi secara otomatis."
            : "Status diperiksa setiap 30 detik."}{" "}
          {!direct &&
            state?.web &&
            "Halaman akan dibuka kembali secara otomatis."}
        </p>
      </section>
    </main>
  );
}
