"use client";
import { useActionState, useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { categoriesLabel, maps, type Business } from "@/lib/outreach/content";
import { findBusinesses } from "./search";
import { manage } from "./actions";
import { SubmitButton } from "@/components/ui/submit-button";
export function ContactForm({ item }: { item?: Business }) {
  return (
    <form action={manage} className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      <input type="hidden" name="op" value="add" />
      <label>
        Nama usaha
        <input
          className="input-base mt-1"
          required
          name="business"
          maxLength={120}
          defaultValue={item?.business}
        />
      </label>
      <label>
        Kota atau kabupaten
        <input
          className="input-base mt-1"
          name="city"
          required
          defaultValue={item?.city}
        />
      </label>
      <label>
        Email usaha
        <input
          type="email"
          name="email"
          required
          className="input-base mt-1"
          defaultValue={item?.email}
        />
      </label>
      <label>
        Telepon usaha
        <input
          name="phone"
          type="tel"
          className="input-base mt-1"
          defaultValue={item?.phone}
        />
      </label>
      <label>
        Situs usaha
        <input
          type="url"
          name="website"
          className="input-base mt-1"
          defaultValue={item?.website}
        />
      </label>
      <label>
        Sumber kontak
        <input
          name="source"
          className="input-base mt-1"
          required
          maxLength={120}
          placeholder="Misalnya, formulir permintaan demo"
          defaultValue={item?.source}
        />
      </label>
      <SubmitButton pendingLabel="Menyimpan…">Tambahkan ke daftar</SubmitButton>
    </form>
  );
}
export default function Finder() {
  const [city, change] = useState(""),
    [category, choose] = useState<keyof typeof categoriesLabel>("makanan");
  const [result, action, busy] = useActionState(findBusinesses, {
    rows: [],
    note: "",
  });
  return (
    <section className="card-base space-y-4 p-5">
      <div>
        <h2 className="text-base font-semibold">Temukan usaha</h2>
        <p className="text-sm text-muted">
          Cari kontak usaha yang tercantum di OpenStreetMap. Data ini tidak
          memastikan skala usaha atau izin menerima email.
        </p>
      </div>
      <form
        action={action}
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
      >
        <label className="text-sm">
          Kota atau kabupaten
          <input
            name="city"
            placeholder="Contoh Bandung"
            className="input-base mt-1"
            required
            value={city}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Jenis usaha
          <select
            className="input-base mt-1"
            name="category"
            value={category}
            onChange={(e) =>
              choose(e.target.value as keyof typeof categoriesLabel)
            }
          >
            {Object.entries(categoriesLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <SubmitButton pendingLabel="Mencari…">
          <Search size={16} /> Cari usaha
        </SubmitButton>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-xs">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="text-muted"
        >
          © Kontributor OpenStreetMap · ODbL
        </a>
        <a
          className="inline-flex items-center gap-1 font-medium text-accent"
          href={maps(categoriesLabel[category] + " " + city)}
          target="_blank"
          rel="noreferrer"
        >
          Cari juga di Google Maps <ExternalLink size={13} />
        </a>
      </div>
      <p role="status" className="text-sm">
        {busy ? "Mengambil data publik…" : result.note}
      </p>
      {!busy && result.rows.length > 0 && (
        <div className="max-h-[480px] divide-y overflow-y-auto">
          {result.rows.map((item) => (
            <article className="space-y-2 py-3 text-sm" key={item.source}>
              <h3 className="font-semibold">{item.business}</h3>
              <div className="flex flex-wrap gap-3 break-all">
                {item.email && <span>{item.email}</span>}
                {item.phone && (
                  <a href={"tel:" + item.phone.replace(/[^0-9+]/g, "")}>
                    {item.phone}
                  </a>
                )}
                {item.website && (
                  <a
                    className="text-accent"
                    href={item.website}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Situs usaha ↗
                  </a>
                )}
                <a
                  className="text-accent"
                  href={maps(item.business + " " + item.city)}
                  rel="noreferrer"
                  target="_blank"
                >
                  Google Maps ↗
                </a>
                <a
                  href={item.source}
                  target="_blank"
                  rel="noreferrer"
                  className="text-muted"
                >
                  Sumber ↗
                </a>
              </div>
              <details>
                <summary className="cursor-pointer text-accent">
                  Tinjau dan simpan
                </summary>
                <ContactForm item={item} />
              </details>
            </article>
          ))}
        </div>
      )}
      <details className="border-t pt-3">
        <summary className="cursor-pointer text-sm font-medium">
          + Tambahkan kontak dari sumber lain
        </summary>
        <ContactForm />
      </details>
    </section>
  );
}
