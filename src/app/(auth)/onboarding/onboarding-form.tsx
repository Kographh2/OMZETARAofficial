"use client";

import { useState } from "react";
import { Field } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { slugify } from "@/lib/utils";
import { createTenantAction } from "./actions";

export function OnboardingForm() {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const effectiveSlug = slugTouched ? slug : slugify(name);

  return (
    <form action={createTenantAction} className="mt-6 space-y-4">
      <Field label="Nama toko" htmlFor="name" help="Nama yang dilihat pelanggan pada halaman pesanan.">
        <input
          id="name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={80}
          className="input-base"
          placeholder="Contoh: Kopi Senja"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field
        label="Tautan pesanan"
        htmlFor="slug"
        help={`Pelanggan membuka: /order/${effectiveSlug || "nama-toko"}`}
      >
        <div className="flex items-stretch">
          <span className="flex items-center rounded-l border border-r-0 border-line bg-paper px-2.5 text-xs text-muted">
            /order/
          </span>
          <input
            id="slug"
            name="slug"
            type="text"
            maxLength={48}
            className="input-base rounded-l-none"
            placeholder="nama-toko"
            value={effectiveSlug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value.toLowerCase());
            }}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          />
        </div>
      </Field>
      <Field label="Deskripsi singkat (opsional)" htmlFor="description">
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={400}
          className="input-base resize-y"
          placeholder="Contoh: Kopi manual brew dan roti panggang, buka setiap hari."
        />
      </Field>
      <div className="rounded border border-line bg-paper px-3 py-2.5 text-xs leading-5 text-muted">
        Membuat toko juga memulai lisensi uji coba sesuai pengaturan platform. Satu akun
        hanya dapat memiliki satu ruang toko pada versi ini. Slug dapat diubah nanti di
        pengaturan, tetapi tautan lama tidak otomatis dialihkan.
      </div>
      <SubmitButton className="w-full" pendingLabel="Menyiapkan toko…">
        Buat toko dan mulai
      </SubmitButton>
    </form>
  );
}
