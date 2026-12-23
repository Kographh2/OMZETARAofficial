"use client";
import { useActionState } from "react";
import { issue } from "@/lib/installations";
import { formatDateTime } from "@/lib/utils";

export function Issuer({
  targets,
}: {
  targets: { value: string; label: string }[];
}) {
  const [result, action, busy] = useActionState(issue, null);
  if (result?.qr)
    return (
      <section className="space-y-3">
        <h2 className="font-semibold">Kredensial {result.platform}</h2>
        <p>{targets.find((t) => t.value === result.target)?.label}</p>
        <p>
          Kirim hanya kepada admin di atas. Minta admin masuk ke dashboard
          sebelum memindai QR. Berlaku hingga{" "}
          {formatDateTime(result.expires_at)} WIB.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={result.qr}
          alt="QR kredensial sekali pakai"
          width={240}
          height={240}
        />
        <code className="block break-all select-all">{result.secret}</code>
        <div className="flex gap-5 underline">
          <a download="aktivasi.png" href={result.qr}>
            Unduh QR
          </a>
          <a href="/super-admin/api">Buat akses lain</a>
        </div>
      </section>
    );
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        Toko · Cabang · Admin
        <select
          className="input-base mt-1"
          name="target"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Pilih penerima akses
          </option>
          {targets.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex gap-6">
        <legend className="mb-2">Jenis aplikasi</legend>
        <label>
          <input type="radio" name="platform" value="desktop" defaultChecked />{" "}
          Desktop
        </label>
        <label>
          <input type="radio" name="platform" value="tablet" /> Tablet
        </label>
      </fieldset>
      <p className="text-muted">
        QR berlaku 30 menit. Admin cabang akan membuat kode angka untuk
        perangkat.
      </p>
      {result?.error && <p role="alert">{result.error}</p>}
      <button disabled={busy} className="rounded bg-ink px-4 py-2 text-white">
        {busy ? "Membuat…" : "Buat QR aktivasi"}
      </button>
    </form>
  );
}
