"use client";
import { useState } from "react";
export function GoogleLogin() {
  const [busy, wait] = useState(false),
    [error, show] = useState(false);
  return (
    <div className="mt-5">
      <button
        type="button"
        disabled={busy}
        className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-ink"
        onClick={async () => {
          wait(true);
          show(false);
          try {
            const r = await fetch("/auth/google", { method: "POST" });
            if (!r.ok) throw Error();
            const { url } = await r.json();
            if (new URL(url).protocol !== "https:") throw Error();
            location.assign(url);
          } catch {
            wait(false);
            show(true);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img width={22} height={22} src="/brand/google-g.png" alt="" />
        {busy ? "Menghubungkan…" : "Lanjutkan dengan Google"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Google belum tersedia. Coba lagi atau gunakan email.
        </p>
      )}
      <p className="mt-4 text-center text-xs text-muted">atau dengan email</p>
    </div>
  );
}
