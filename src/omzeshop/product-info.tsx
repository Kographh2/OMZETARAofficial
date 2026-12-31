"use client";
import { useState } from "react";
import { Star, ChevronRight, Wallet, Store as StoreIcon } from "lucide-react";
import {
  type Data,
  type Product,
  type Store,
  rupiah,
  date,
  price,
} from "./model";

const levels = [5, 4, 3, 2, 1];
function stats(d: Data, id: string) {
  const counts = d.ratings?.counts?.[id] ?? {};
  const n = levels.reduce((sum, k) => sum + (counts[k] || 0), 0);
  const total = levels.reduce((sum, k) => sum + k * (counts[k] || 0), 0);
  return {
    counts,
    n,
    avg: n
      ? (total / n).toLocaleString("id-ID", {
          maximumFractionDigits: 1,
          minimumFractionDigits: 1,
        })
      : "—",
  };
}
export function RatingLabel({ d, id }: { d: Data; id: string }) {
  const { avg, n } = stats(d, id);
  return n ? (
    <span className="os-rating-label">
      <Star size={14} fill="currentColor" /> {avg} · {n} penilaian
    </span>
  ) : null;
}
export function RateItem({
  d,
  invoice,
  item,
  name,
  run,
}: {
  d: Data;
  invoice: string;
  item: string;
  name: string;
  run: (input: Record<string, unknown>, message: string) => Promise<boolean>;
}) {
  const [score, set] = useState(0),
    [busy, wait] = useState(false),
    [saved, mark] = useState(0);
  const done = d.ratings?.mine?.[invoice + ":" + item] || saved;
  if (done)
    return (
      <p className="os-rating-label">
        Penilaian Anda untuk {name} · {done} ★
      </p>
    );
  return (
    <details className="os-rate">
      <summary>Beri penilaian · {name}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !score) return;
          const note = new FormData(e.currentTarget).get("note");
          wait(true);
          try {
            if (
              await run(
                { op: "rate", invoice, item, note, score },
                "Terima kasih atas penilaian Anda.",
              )
            )
              mark(score);
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <legend>Bagaimana kualitas produknya?</legend>
          <div className="os-stars">
            {[1, 2, 3, 4, 5].map((k) => (
              <button
                key={k}
                type="button"
                aria-label={k + " bintang"}
                aria-pressed={score === k}
                onClick={() => set(k)}
              >
                <Star size={26} fill={score >= k ? "currentColor" : "none"} />
              </button>
            ))}
          </div>
          <label>
            Ulasan publik (opsional)
            <textarea
              maxLength={400}
              name="note"
              placeholder="Ceritakan pengalaman Anda tanpa menyertakan data pribadi."
            />
          </label>
        </fieldset>
        <button disabled={!score || busy} className="os-primary">
          {busy ? "Mengirim…" : "Kirim penilaian"}
        </button>
      </form>
    </details>
  );
}

export function ProductInfo({
  d,
  p,
  s,
  link,
}: {
  d: Data;
  p: Product;
  s: Store;
  link: (path: string) => string;
}) {
  const { counts, n, avg } = stats(d, p.id);
  const notes = d.ratings?.recent?.filter((r) => r.product === p.id) ?? [];
  const stores = new Map(
    d.stores.filter((t) => t.approved).map((t) => [t.id, t]),
  );
  const visible = d.products.filter(
    (q) => q.visible && stores.has(q.tenant_id),
  );
  const others = visible
    .filter((q) => q.id !== p.id && q.stock > 0)
    .sort(
      (a, b) =>
        Number(b.category === p.category) - Number(a.category === p.category),
    );
  return (
    <>
      <div className="os-feedback">
        <section>
          <h2>Penilaian produk</h2>
          {d.ratings ? (
            <>
              <div className="os-score">
                <div>
                  <strong>{avg}</strong>
                  <small>{n} penilaian</small>
                </div>
                <div>
                  {levels.map((k) => {
                    const count = counts[k] || 0;
                    const percent = n ? (100 * count) / n : 0;
                    return (
                      <div
                        className="os-score-line"
                        key={k}
                        title={count + " penilaian"}
                      >
                        <span>{k} ★</span>
                        <meter
                          aria-label={k + " bintang"}
                          value={percent}
                          max="100"
                        />
                        <span>
                          {percent.toLocaleString("id-ID", {
                            maximumFractionDigits: 1,
                          })}
                          %
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              {!n && (
                <small>
                  Belum ada penilaian. Pembeli bisa menilai setelah
                  mengonfirmasi penerimaan di Pesanan.
                </small>
              )}
              {notes.map((r, i) => (
                <article key={i}>
                  <strong>{r.stars} ★</strong> · Pembeli terverifikasi{" "}
                  <small>{date(r.created_at)}</small>
                  <p>{r.body}</p>
                </article>
              ))}
            </>
          ) : (
            <p>Penilaian belum tersedia.</p>
          )}
        </section>
        <section className="os-vendor">
          <StoreIcon size={24} />
          <h2>{s.name}</h2>
          <small>
            {s.city} · {visible.filter((q) => q.tenant_id === s.id).length}{" "}
            produk
          </small>
          {s.description && <p>{s.description}</p>}
          <a href={link(s.slug)}>
            Kunjungi toko <ChevronRight size={16} />
          </a>
        </section>
      </div>
      {[true, false].map((same) => {
        const products = others
          .filter((q) => (q.tenant_id === s.id) === same)
          .slice(0, 8);
        if (!products.length) return null;
        return (
          <section className="os-more" key={String(same)}>
            <h2>
              {same ? "Lainnya dari " + s.name : "Pilihan dari toko lain"}
            </h2>
            <div>
              {products.map((q) => (
                <a key={q.id} href={link("produk/" + q.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" src={q.image} alt="" />
                  <span>{q.name}</span>
                  <strong>{rupiah(price(q))}</strong>
                  <small>{stores.get(q.tenant_id)?.name}</small>
                  <RatingLabel d={d} id={q.id} />
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
export function HomeBalance({
  d,
  link,
}: {
  d: Data;
  link: (path: string) => string;
}) {
  const wallets =
    d.wallets
      ?.filter(
        (w) =>
          w.credit &&
          w.store !== d.mine &&
          d.stores.some((s) => s.approved && s.id === w.store),
      )
      .sort((a, b) => b.balance - a.balance) ?? [];
  return (
    <section aria-label="OMZEPAY" className="os-paystrip">
      <a href={link("akun#omzepay")}>
        <Wallet size={20} />
        OMZEPAY
      </a>
      {d.me ? (
        wallets.length ? (
          <div>
            {wallets.map((w) => (
              <a
                key={w.store}
                href={link(
                  "akun?store=" + encodeURIComponent(w.store) + "#omzepay",
                )}
              >
                <small>{d.stores.find((s) => s.id === w.store)?.name}</small>
                <strong>{rupiah(w.balance)}</strong>
              </a>
            ))}
          </div>
        ) : (
          <small>Belum ada saldo toko aktif</small>
        )
      ) : (
        <a href={link("akun")}>
          Masuk untuk lihat saldo <ChevronRight size={15} />
        </a>
      )}
    </section>
  );
}
