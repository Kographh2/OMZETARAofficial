"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Monitor, Tablet } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/layout";
import { claim, installations, revoke } from "@/lib/installations";
import { formatDateTime } from "@/lib/utils";
import styles from "./motion.module.css";

type Rows = Awaited<ReturnType<typeof installations>>;
export function Connections({ initial }: { initial: Rows }) {
  const [rows, setRows] = useState(initial);
  const [key, setKey] = useState("");
  const [result, action, busy] = useActionState(claim, null);
  const [problem, setProblem] = useState("");
  const [now, setNow] = useState(0);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    const fragment = location.hash.slice(1);
    if (/^[a-f0-9]{32}$/.test(fragment)) {
      setKey(fragment);
      history.replaceState(null, "", location.pathname);
    }
    setNow(Date.now());
  }, []);
  const current = rows?.find((row) => row.id === result?.id);
  const waiting =
    result?.pin &&
    !current?.connected_at &&
    now < Date.parse(result.expires_at);
  useEffect(() => {
    if (!result?.pin) return;
    setKey("");
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const fresh = await installations();
        if (!stopped) setRows(fresh);
      } catch {
        if (!stopped) setRows(null);
      }
      if (!stopped) {
        setNow(Date.now());
        if (waiting) timer = setTimeout(refresh, 3000);
      }
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [result, waiting]);

  async function disconnect(id: string) {
    if (!confirm("Cabut akses ini? Perangkat perlu diaktivasi ulang.")) return;
    setRemoving(true);
    setProblem("");
    try {
      if (!(await revoke(id))) throw new Error();
      if (id === result?.id) location.reload();
      else setRows(await installations());
    } catch {
      setProblem("Gagal mencabut akses. Muat ulang dan coba lagi.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="grid items-start gap-5 text-sm lg:grid-cols-[minmax(290px,360px)_1fr]">
      <Card>
        <CardHeader
          title={result?.pin ? "Aktivasi perangkat" : "Hubungkan aplikasi"}
        />
        {result?.pin ? (
          <div className="space-y-3 p-5" role="status">
            {current?.connected_at ? (
              <div className="text-center">
                <span className={styles.done}>
                  <Check size={36} strokeWidth={3} />
                </span>
                <strong>Aplikasi terhubung</strong>
                <p>
                  {current.branch} · {current.manager}
                </p>
              </div>
            ) : waiting ? (
              <>
                <p>
                  Masukkan kode ini saat pertama membuka aplikasi{" "}
                  {current?.platform} di {current?.branch}.
                </p>
                <div className="select-all font-mono text-3xl tracking-widest">
                  {result.pin}
                </div>
                <p className="text-muted">
                  Menunggu perangkat hingga {formatDateTime(result.expires_at)}{" "}
                  WIB. Biarkan halaman ini terbuka.
                </p>
              </>
            ) : (
              <p>
                Kode berakhir. Periksa daftar perangkat sebelum meminta QR baru.
              </p>
            )}
            <a className="block underline" href="/applications">
              Kembali ke formulir
            </a>
          </div>
        ) : (
          <form action={action} className="space-y-4 p-4">
            <label className="block">
              Kredensial dari Admin OMZETARA
              <input
                name="key"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value.trim())}
                className="input-base mt-1"
                required
                placeholder="Tempel kode dari QR"
              />
            </label>
            <label className="block">
              Nama kepala cabang
              <input
                name="manager"
                required
                maxLength={80}
                className="input-base mt-1"
                placeholder="Nama penanggung jawab"
              />
            </label>
            {result?.error && <p role="alert">{result.error}</p>}
            <button
              disabled={busy}
              className="rounded bg-ink px-4 py-2 text-white"
            >
              {busy ? "Memeriksa…" : "Buat kode perangkat"}
            </button>
          </form>
        )}
      </Card>
      <Card>
        <CardHeader
          title="Akses cabang"
          description="Status aktivasi perangkat, bukan indikator koneksi internet."
        />
        {problem && (
          <p role="alert" className="p-4">
            {problem}
          </p>
        )}
        {!rows ? (
          <p role="alert" className="p-4">
            Status gagal dimuat.{" "}
            <a href="/applications" className="underline">
              Muat ulang
            </a>
          </p>
        ) : !rows.length ? (
          <p className="p-4 text-muted">Belum ada perangkat terdaftar.</p>
        ) : (
          rows.map((row) => {
            const Icon = row.platform === "desktop" ? Monitor : Tablet;
            return (
              <div
                key={row.id}
                className="flex flex-wrap items-center gap-3 border-b border-line p-4"
              >
                <Icon size={22} />
                <div className="min-w-0 flex-1 break-words">
                  <strong className="capitalize">
                    {row.platform} · {row.branch}
                  </strong>
                  <p>{row.manager || "Menunggu admin"}</p>
                  {row.connected_at ? (
                    <p className="text-xs text-green-700">
                      ✓ Terhubung · {formatDateTime(row.connected_at)} WIB
                    </p>
                  ) : (
                    <p className="text-xs text-muted">
                      {now >= Date.parse(row.expires_at)
                        ? "Kedaluwarsa"
                        : "Menunggu aktivasi"}{" "}
                      · {formatDateTime(row.expires_at)} WIB
                    </p>
                  )}
                </div>
                <button
                  disabled={removing}
                  onClick={() => disconnect(row.id)}
                  className="text-xs text-red-700 underline"
                >
                  Cabut akses
                </button>
              </div>
            );
          })
        )}
      </Card>
    </div>
  );
}
