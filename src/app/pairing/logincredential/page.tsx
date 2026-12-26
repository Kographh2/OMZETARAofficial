"use client";
import { useEffect, useState } from "react";
import { BrandWordmark } from "@/components/brand";
import { ScanLine } from "lucide-react";

export default function Pairing() {
  const [challenge, setChallenge] = useState<string | null>(null);
  const [tv, setTv] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const sync = () => {
      const key = location.hash.slice(1);
      setTv("");
      setChallenge(/^[a-f0-9]{64}$/.test(key) ? key : "");
      setError("");
      setCode("");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-white p-6 sm:p-9">
        <BrandWordmark />
        <div className="mb-4 mt-8 flex items-center gap-2 text-sm font-semibold text-accent">
          <ScanLine size={20} /> Layar pelanggan
        </div>
        <h1 className="text-2xl font-semibold text-ink">
          Hubungkan layar antrean atau QRIS
        </h1>
        {challenge === null ? (
          <p>Memuat...</p>
        ) : (
          <form
            className="mt-4 space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              try {
                const res = await fetch("/api/monitor", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ challenge: challenge || tv, code }),
                  signal: AbortSignal.timeout?.(12000),
                });
                if (res.ok) {
                  const data = await res.json();
                  location.replace(data.path);
                  return;
                }
                setError(
                  res.status === 429
                    ? "Terlalu banyak percobaan. Tunggu satu menit."
                    : res.status >= 500
                      ? "Layanan belum tersedia. Coba lagi."
                      : "Kode salah atau QR sudah tidak berlaku. Periksa kode atau pindai QR baru.",
                );
              } catch {
                setError("Koneksi terputus. Periksa jaringan dan coba lagi.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {!challenge && (
              <div>
                <p className="mb-4 text-sm leading-6 text-muted">
                  Di kasir, pilih Monitor 2 · Antrean atau Layar QRIS, lalu
                  Hubungkan via browser. Pindai QR atau gunakan ID layar untuk
                  TV tanpa kamera.
                </p>
                <label htmlFor="tv" className="text-sm">
                  ID layar (12 karakter)
                </label>
                <input
                  id="tv"
                  type="text"
                  autoComplete="off"
                  required
                  maxLength={12}
                  value={tv}
                  onChange={(e) =>
                    setTv(
                      e.target.value.toUpperCase().replace(/[^0-9A-F]/g, ""),
                    )
                  }
                  className="mt-2 w-full rounded-md border border-line p-3 text-center font-mono text-xl tracking-wider"
                />
              </div>
            )}
            <label
              className="block text-sm leading-6 text-muted"
              htmlFor="code"
            >
              Masukkan 6 huruf dan angka yang tertera di bawah QR pada layar
              kasir.
            </label>
            <input
              id="code"
              aria-label="Kode pairing"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              maxLength={6}
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
              }
              placeholder="------"
              className="w-full rounded-md border border-line py-3 pl-2 text-center font-mono text-3xl font-bold tracking-[.25em] text-ink focus:outline-accent"
            />
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <button
              className="w-full rounded-md bg-ink py-3 font-semibold text-white disabled:opacity-50"
              disabled={
                busy || code.length !== 6 || (!challenge && tv.length !== 12)
              }
            >
              {busy ? "Menghubungkan..." : "Hubungkan layar"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
