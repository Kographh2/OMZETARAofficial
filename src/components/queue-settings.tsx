"use client";
import { useState, useEffect } from "react";
import { FileUp, Type, Trash2, Loader2, Tv, Ticket, Check } from "lucide-react";
import { configureQueue, prepareQueueUpload } from "@/lib/queue-actions";
import { createBrowserSupabase } from "@/lib/supabase/client";
import {
  maxPromoBytes,
  promoBucket,
  promoFileType,
  isMediaUrl,
  validPromoHeader,
  mediaTypes,
} from "@/lib/queue-media";

export function QueueSettings({
  initialEnabled,
  initialPromo,
  canWrite,
}: {
  initialEnabled: boolean;
  initialPromo: string;
  canWrite: boolean;
}) {
  const [saved, setSaved] = useState({
    enabled: initialEnabled,
    promo: initialPromo,
  });
  const [enabled, toggle] = useState(initialEnabled);
  const [media, chooseMedia] = useState(isMediaUrl(initialPromo));
  const [text, edit] = useState(media ? "" : initialPromo);
  const [file, pick] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [removed, remove] = useState(false);
  const [busy, wait] = useState("");
  const [error, fail] = useState("");
  const [done, success] = useState(false);
  const [broken, setBroken] = useState(false);
  const oldMedia = isMediaUrl(saved.promo) ? saved.promo : "";
  const src = file ? preview : removed ? "" : oldMedia;
  const video = file
    ? promoFileType(file.name, file.type)?.startsWith("video/")
    : /\.(mp4|webm)$/i.test(src);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => setBroken(false), [src]);
  function reset() {
    fail("");
    success(false);
  }
  function selectFile(next?: File) {
    if (!next) return;
    reset();
    if (!promoFileType(next.name, next.type))
      return fail("Pilih JPG, PNG, WebP, MP4 atau WebM.");
    if (!next.size || next.size > maxPromoBytes)
      return fail("File kosong atau lebih besar dari 25 MB.");
    pick(next);
    remove(false);
  }
  async function save() {
    if (busy) return;
    reset();
    wait("Menyimpan…");
    try {
      let promo:
        | { kind: "keep" }
        | { kind: "text"; text: string }
        | { kind: "file"; id: string; mime: string; size: number } = {
        kind: "keep",
      };
      if (canWrite && media && file) {
        const mime = promoFileType(file.name, file.type);
        if (
          !mime ||
          broken ||
          !validPromoHeader(
            new Uint8Array(await file.slice(0, 512).arrayBuffer()),
            mime,
          )
        )
          return fail("File tidak dapat diputar atau dibuka. Pilih file lain.");
        const client = createBrowserSupabase();
        if (!client) return fail("Layanan unggah belum tersedia.");
        wait("Mengunggah media…");
        const ticket = await prepareQueueUpload({ mime, size: file.size });
        if ("error" in ticket) return fail(ticket.error!);
        const uploaded = await client.storage
          .from(promoBucket)
          .uploadToSignedUrl(
            ticket.path,
            ticket.token,
            file.type ? file : file.slice(0, file.size, mime),
            {
              contentType: mime,
              upsert: false,
            },
          );
        if (uploaded.error)
          return fail("Unggahan gagal. Periksa koneksi dan coba lagi.");
        promo = { kind: "file", id: ticket.id, mime, size: file.size };
        wait("Memeriksa media…");
      } else if (canWrite && !media) {
        if (text !== saved.promo) promo = { kind: "text", text };
      } else if (canWrite && removed) {
        promo = { kind: "text", text: "" };
      } else if (canWrite && !oldMedia)
        return fail(
          "Pilih file atau gunakan pilihan teks untuk menyimpan tanpa media.",
        );
      const result = await configureQueue({ enabled, promo });
      if ("error" in result) return fail(result.error!);
      setSaved(result);
      pick(null);
      remove(false);
      success(true);
      if (!result.promo) {
        chooseMedia(false);
        edit("");
      }
    } catch {
      fail("Gagal menyimpan. Periksa koneksi dan coba lagi.");
    } finally {
      wait("");
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      aria-busy={!!busy}
      className="grid items-start gap-5 text-sm lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
    >
      <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        <section className="space-y-4 rounded-xl border border-line bg-white p-5">
          <div className="flex items-center gap-2">
            <Ticket size={20} />
            <h2 className="font-semibold">Mode demo antrean</h2>
            <span className="rounded bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-800">
              Beta
            </span>
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-4 border-y py-4">
            <span>
              <b>Aktifkan antrean</b>
              <small className="mt-1 block text-muted">
                Status tersimpan · {saved.enabled ? "Aktif" : "Nonaktif"}
              </small>
            </span>
            <input
              className="h-5 w-5 accent-blue-700"
              type="checkbox"
              role="switch"
              checked={enabled}
              disabled={!canWrite && !saved.enabled}
              onChange={(e) => {
                reset();
                toggle(e.target.checked);
              }}
            />
          </label>
          <p className="leading-relaxed text-muted">
            Berlaku untuk pesanan baru di semua cabang. Nomor online digunakan
            bersama per toko. Pesanan langsung mengikuti kasir yang menerima
            pesanan.{" "}
            <strong className="text-ink">Transaksi tetap nyata.</strong>
          </p>
        </section>
        <fieldset
          disabled={!canWrite}
          className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-5"
        >
          <h2 className="font-semibold">Promosi toko</h2>
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((value) => (
              <button
                type="button"
                key={String(value)}
                aria-pressed={media === value}
                onClick={() => {
                  reset();
                  chooseMedia(value);
                }}
                className="flex items-center justify-center gap-2 rounded-lg border border-line py-3 font-medium aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-800"
              >
                {value ? <FileUp size={17} /> : <Type size={17} />}{" "}
                {value ? "Media" : "Teks"}
              </button>
            ))}
          </div>
          {media ? (
            <div className="space-y-3">
              <label className="block cursor-pointer rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center focus-within:ring-2">
                <FileUp className="mx-auto mb-2 text-blue-700" />
                <span className="font-semibold text-blue-700">
                  {src ? "Ganti file" : "Pilih file"}
                </span>
                <input
                  type="file"
                  className="sr-only"
                  accept={Object.keys(mediaTypes).join(",")}
                  onChange={(e) => {
                    selectFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <small className="mt-2 block text-muted">
                  JPG, PNG, WebP, MP4 atau WebM · Maks. 25 MB
                </small>
              </label>
              {src && (
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate">
                    {file?.name || "Media saat ini"}
                  </span>
                  <button
                    type="button"
                    className="flex shrink-0 items-center gap-1 text-red-700"
                    onClick={() => {
                      reset();
                      pick(null);
                      remove(!file);
                    }}
                  >
                    <Trash2 size={15} />
                    {file ? "Batalkan pilihan" : "Hapus media"}
                  </button>
                </div>
              )}
              {removed && (
                <p>
                  Media akan dihapus setelah disimpan.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      reset();
                      remove(false);
                    }}
                  >
                    Urungkan
                  </button>
                </p>
              )}
              <p className="text-xs text-muted">
                Gunakan media yang boleh dilihat publik. Video diputar tanpa
                suara hingga 20 detik per giliran.
              </p>
            </div>
          ) : (
            <label className="block">
              Pesan promosi
              <textarea
                className="mt-2 block min-h-28 w-full rounded-lg border border-line p-3"
                placeholder="Gratis es teh untuk setiap paket makan siang"
                maxLength={1024}
                value={text}
                onChange={(e) => {
                  reset();
                  edit(e.target.value);
                }}
              />
              <small className="text-muted">
                {oldMedia
                  ? "Menyimpan teks akan menggantikan media saat ini."
                  : "Kosongkan jika belum ada promosi."}
              </small>
            </label>
          )}
        </fieldset>
        <div className="space-y-3">
          {!canWrite && (
            <p>Toko dalam mode baca. Anda hanya dapat menonaktifkan antrean.</p>
          )}
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="flex gap-2 font-medium">
              <Check size={18} />
              Pengaturan tersimpan.
            </p>
          )}
          <button
            disabled={!!busy || (!canWrite && (enabled || !saved.enabled))}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 font-semibold text-white disabled:opacity-50 sm:w-auto"
          >
            {busy && <Loader2 className="animate-spin" size={16} />}
            {busy || "Simpan pengaturan"}
          </button>
        </div>
      </fieldset>
      <aside className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <Tv size={19} />
          Pratinjau promosi
        </h2>
        <div className="grid aspect-video place-items-center overflow-hidden rounded-lg bg-[#0b1f44] text-center text-white">
          {media && src && !broken ? (
            video ? (
              <video
                className="h-full min-h-0 w-full object-contain"
                controls
                muted
                playsInline
                src={src}
                onError={() => setBroken(true)}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="h-full min-h-0 w-full object-contain"
                src={src}
                alt="Pratinjau promosi"
                onError={() => setBroken(true)}
              />
            )
          ) : (
            <p className="max-h-full max-w-full overflow-auto whitespace-pre-line break-words p-5 font-semibold">
              {media
                ? broken
                  ? "Media tidak dapat ditampilkan."
                  : "Pilih gambar atau video"
                : text.trim() || "Promosi toko"}
            </p>
          )}
        </div>
        <p className="leading-relaxed text-muted">
          Saat kasir memanggil nomor, layar kembali ke antrean. Pesan singkat
          OMZETARA juga tampil bergantian.
        </p>
        <p className="border-t pt-4 text-muted">
          Aktifkan pemesanan online agar kode QR menu tampil di layar pelanggan.
        </p>
      </aside>
    </form>
  );
}
