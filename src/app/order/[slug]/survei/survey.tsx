"use client";
import { Star } from "lucide-react";
import { useEffect, useState } from "react";
export default function Survey({
  action,
  slug,
  answered,
  points,
}: {
  action: (f: FormData) => Promise<boolean>;
  slug: string;
  answered: boolean;
  points: boolean;
}) {
  const [rating, rate] = useState(0);
  const [claim, set] = useState(""),
    [done, finish] = useState(answered),
    [busy, wait] = useState(false),
    [error, warn] = useState(false);
  useEffect(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get("claim");
    if (code && /^[a-f0-9-]{36}$/i.test(code)) set(code);
  }, []);
  return (
    <>
      {points && claim && (
        <a
          className="block rounded-lg bg-accent p-4 text-center font-semibold text-white"
          href={"/order/" + slug + "#claim=" + claim}
        >
          Klaim poin tanpa mengisi survei →
        </a>
      )}
      {done ? (
        <p role="status">
          Terima kasih. Tanggapan untuk struk ini sudah diterima toko.
        </p>
      ) : (
        <form
          className="card-base space-y-5 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            wait(true);
            warn(false);
            try {
              if (await action(new FormData(e.currentTarget))) finish(true);
              else warn(true);
            } catch {
              warn(true);
            } finally {
              wait(false);
            }
          }}
        >
          <fieldset>
            <legend className="mb-4 text-xl font-semibold">
              Seberapa puas kamu dengan pesanan ini?
            </legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  className="flex flex-1 cursor-pointer justify-center rounded-md py-3 has-[:focus-visible]:outline"
                  key={n}
                >
                  <input
                    className="sr-only"
                    required
                    type="radio"
                    name="stars"
                    aria-label={n + " bintang"}
                    checked={rating === n}
                    onChange={() => rate(n)}
                    value={n}
                  />
                  <Star
                    aria-hidden="true"
                    size={34}
                    className={
                      n <= rating
                        ? "fill-amber-400 text-amber-500"
                        : "text-slate-300"
                    }
                  />
                </label>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted">
              <span>Sangat kecewa</span>
              <span>Sangat puas</span>
            </div>
          </fieldset>
          <label className="block">
            Pesan untuk toko (opsional)
            <textarea
              className="input-base mt-2 min-h-28"
              name="note"
              maxLength={500}
              placeholder="Apa yang bisa kami perbaiki?"
            />
          </label>
          <p className="text-xs text-muted">
            Admin Toko menerima penilaian bersama nomor pesanan. Hindari data
            pribadi.
          </p>
          <button
            disabled={busy}
            className="w-full rounded-lg bg-ink p-3 font-semibold text-white"
          >
            {busy ? "Mengirim…" : "Kirim penilaian"}
          </button>
          {error && (
            <p role="alert">
              Belum terkirim. Periksa koneksi dan pastikan struk belum dinilai
              atau kedaluwarsa.
            </p>
          )}
        </form>
      )}
    </>
  );
}
