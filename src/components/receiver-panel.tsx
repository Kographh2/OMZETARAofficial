"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateReceiver, publishReceiver } from "@/lib/receiver-action";
import { readStatic } from "@/lib/receiver-qr";
import { RefreshCw, Smartphone } from "lucide-react";
type Props = {
  platform: boolean;
  granted: boolean;
  slug: string;
  revision: string;
  merchant: string | null;
  payload: string | null;
  approved: boolean;
  seen: string | null;
  personal: boolean;
  maintenance: string | null;
  apk: boolean;
  signals: { source: string; amount: number; received: string }[];
};
const style =
  "inline-flex items-center gap-2 rounded border border-line bg-white px-3 py-2 text-sm font-medium disabled:opacity-50";
const date = (s: string) =>
  new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
export function ReceiverPanel(p: Props) {
  const [raw, set] = useState(""),
    [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [code, show] = useState("");
  const router = useRouter();
  async function scan(file?: File) {
    set("");
    say("");
    if (!file) return;
    wait(true);
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5242880)
        throw Error();
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.close();
      const { default: decode } = await import("jsqr");
      const qr = decode(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        canvas.width,
        canvas.height,
      );
      if (!qr) throw Error();
      say("Merchant terbaca · " + readStatic(qr.data));
      set(qr.data);
    } catch {
      say(
        "QRIS statis tidak terbaca. Gunakan gambar yang jelas, maksimal 5 MB.",
      );
    } finally {
      wait(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement;
    if (!button?.value) return;
    const data = new FormData(e.currentTarget);
    data.set("slug", p.slug);
    data.set("revision", p.revision);
    data.set("op", button.value);
    if (button.value !== "approve")
      for (const name of ["partner", "key", "confirm"]) data.delete(name);
    if (button.value !== "publish") data.delete("apk");
    if (button.value === "qr") data.set("payload", raw);
    wait(true);
    say("");
    show("");
    try {
      const result =
        button.value === "publish"
          ? await publishReceiver(data)
          : await updateReceiver(data);
      if (result.error) say(result.error);
      else {
        set("");
        show(result.code || "");
        say("Tersimpan.");
        router.refresh();
      }
    } catch {
      say("Perubahan gagal. Periksa koneksi.");
    } finally {
      wait(false);
    }
  }
  function action(value: string, label: string, disabled = false) {
    return (
      <button value={value} className={style} disabled={disabled}>
        {label}
      </button>
    );
  }
  return (
    <form
      onSubmit={submit}
      className="rounded-lg border border-line bg-paper p-4 text-sm"
    >
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <Smartphone size={18} />
            QRIS personal
          </h3>
          {p.platform ? (
            action(
              p.granted ? "deny" : "allow",
              p.granted ? "Cabut akses" : "Berikan akses privat",
            )
          ) : (
            <button
              type="button"
              className={style}
              onClick={() => router.refresh()}
            >
              <RefreshCw size={14} />
              Perbarui
            </button>
          )}
        </div>
        {p.platform && !p.apk && (
          <div>
            <label>
              Rilis privat Android
              <input
                type="file"
                name="apk"
                accept=".apk"
                className="input-base"
              />
            </label>
            {action("publish", "Simpan APK resmi")}
          </div>
        )}
        {p.granted && (
          <>
            {p.maintenance && (
              <p role="status">
                Pemeliharaan berlangsung. Setelah 30 detik, transaksi baru
                memakai jalur standar yang telah diizinkan. QRIS personal
                kembali saat selesai kecuali dialihkan manual.
              </p>
            )}
            <p>
              {p.personal ? "Personal dipilih" : "Jalur standar dipilih"} ·{" "}
              {p.approved ? "Proyek disetujui" : "Menunggu verifikasi merchant"}
            </p>
            {p.merchant && (
              <details>
                <summary className="cursor-pointer font-medium">
                  {p.merchant} · Lihat data QRIS
                </summary>
                <code className="mt-2 block break-all">{p.payload}</code>
              </details>
            )}
            {p.platform ? (
              p.merchant &&
              !p.approved && (
                <>
                  <input
                    className="input-base"
                    placeholder="Partner ID proyek khusus merchant"
                    aria-label="Partner ID"
                    name="partner"
                    autoComplete="off"
                  />
                  <textarea
                    className="input-base"
                    name="key"
                    aria-label="Kunci privat proyek"
                    placeholder="Kunci privat proyek merchant"
                    autoComplete="off"
                  />
                  <label className="block">
                    <input type="checkbox" name="confirm" /> Identitas QRIS,
                    persetujuan penyedia, rekening langsung dan webhook proyek
                    ini sudah diverifikasi.
                  </label>
                  {action("approve", "Setujui proyek")}
                </>
              )
            ) : (
              <>
                <p>
                  Gunakan satu HP Android untuk semua cabang. Aktifkan QRIS pada
                  cabang yang diizinkan di bawah. Memilih personal menggantikan
                  jalur standar untuk transaksi kasir baru. VA dan pesanan
                  online tetap terpisah.
                </p>
                {!p.approved && (
                  <>
                    <label className="block">
                      QRIS statis toko
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="input-base mt-1"
                        onChange={(e) => void scan(e.target.files?.[0])}
                      />
                    </label>
                    {raw && (
                      <>
                        <code className="block break-all">{raw}</code>
                        {action("qr", "Ajukan QRIS untuk verifikasi")}
                      </>
                    )}
                    <p>
                      Gambar dibaca di perangkat ini. QRIS bernominal
                      diterbitkan oleh penyedia setelah proyek disetujui.
                    </p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  {p.apk ? (
                    <a href="/api/receiver/download" download className={style}>
                      Unduh Android
                    </a>
                  ) : (
                    <span>Installer belum tersedia.</span>
                  )}
                  {action("pair", "Buat kode pairing")}
                  {p.seen && action("unlink", "Putuskan HP")}
                </div>
                {code && (
                  <div className="border-l-2 border-ink pl-3">
                    <strong className="font-mono text-xl tracking-widest">
                      {code}
                    </strong>
                    <p>
                      Sekali pakai · 5 menit. Pairing baru menggantikan HP lama.
                    </p>
                  </div>
                )}
                <p>
                  Kontak terakhir ·{" "}
                  {p.seen ? date(p.seen) + " WIB" : "Belum terhubung"}
                </p>
                {p.personal
                  ? action("default", "Kembali ke jalur standar")
                  : action(
                      "personal",
                      "Ganti jalur standar ke personal",
                      !p.seen || !p.approved || !!p.maintenance,
                    )}
                <div className="border-t border-line pt-3">
                  <strong>Sinyal HP terakhir</strong>
                  <p className="text-xs text-muted">
                    Hanya untuk pemeriksaan. Status lunas mengikuti webhook
                    resmi.
                  </p>
                  {!p.signals.length && <p>Belum ada sinyal masuk.</p>}
                  {p.signals.map((s) => (
                    <div
                      key={s.received + s.source}
                      className="flex flex-wrap justify-between gap-2 border-b py-2 text-xs"
                    >
                      <span className="break-all">
                        {s.source} · {date(s.received)} WIB
                      </span>
                      <strong>Rp{s.amount.toLocaleString("id-ID")}</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <p role="status">{busy ? "Memproses…" : notice}</p>
      </fieldset>
    </form>
  );
}
