import { requireSuperAdmin } from "@/lib/auth";
import { getBio, icons } from "@/lib/publications";
import { saveBio } from "../../publication-actions";
import { SubmitButton } from "@/components/ui/submit-button";
export default async function BioSettings({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string }>;
}) {
  await requireSuperAdmin();
  const bio = await getBio();
  return (
    <form
      action={saveBio}
      className="mx-auto grid max-w-3xl gap-5 rounded-xl border bg-white p-6"
    >
      <h1 className="text-2xl font-bold">Bio & tautan</h1>
      <a href="/bio" target="_blank" className="text-blue-700 underline">
        Lihat halaman publik /bio ↗
      </a>
      <p role="status">{(await searchParams).notif}</p>
      <label>
        Judul
        <input
          required
          className="mt-1 block w-full rounded border p-3"
          maxLength={48}
          name="title"
          defaultValue={bio.title}
        />
      </label>
      <label>
        Deskripsi
        <textarea
          required
          className="mt-1 block w-full rounded border p-3"
          name="text"
          maxLength={200}
          defaultValue={bio.text}
        />
      </label>
      <p className="text-sm">
        Tautan pertama ditonjolkan. Kosongkan nama dan URL untuk menghapus.
        Pilih ikon dari{" "}
        <a
          className="underline"
          target="_blank"
          href="https://lucide.dev/icons/"
        >
          Lucide
        </a>
        .
      </p>
      <datalist id="icons">
        {icons.map((i) => (
          <option key={i} value={i} />
        ))}
      </datalist>
      {Array.from({ length: 10 }, (_, i) => (
        <fieldset
          key={i}
          className="grid gap-2 border-t pt-2 sm:grid-cols-[1fr_2fr_1fr]"
        >
          <legend className="text-xs font-bold">Tautan {i + 1}</legend>
          <input
            aria-label="Nama tautan"
            name="label"
            className="min-w-0 rounded border p-2"
            placeholder="Nama"
            defaultValue={bio.links[i]?.label}
            maxLength={55}
          />
          <input
            aria-label="URL"
            name="url"
            className="min-w-0 rounded border p-2"
            type="url"
            placeholder="https://"
            defaultValue={bio.links[i]?.url}
          />
          <input
            aria-label="Ikon Lucide"
            name="icon"
            className="min-w-0 rounded border p-2"
            list="icons"
            defaultValue={bio.links[i]?.icon || "Link"}
          />
        </fieldset>
      ))}
      <SubmitButton>Simpan bio</SubmitButton>
    </form>
  );
}
