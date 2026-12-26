import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Monitor } from "lucide-react";
import { WindowsDownload } from "@/components/windows-download";
import release from "@/lib/windows-release.json";

export const metadata = {
  title: "Unduh OMZETARA Kasir untuk Windows",
  description:
    "Pasang aplikasi OMZETARA Kasir untuk Windows 10 dan 11 64-bit. Unduh satu file instalasi dan hubungkan kasir ke cabang Anda.",
};

const steps = [
  [
    "Jalankan pemasang",
    "Tutup aplikasi kasir yang sedang berjalan. Buka file .exe dari folder Unduhan. Pastikan komputer terhubung ke internet.",
  ],
  [
    "Buat pintasan",
    "Ikuti petunjuk di layar. Centang Buat pintasan di Desktop sebelum selesai. Aplikasi juga bisa dibuka dari Start Menu.",
  ],
  [
    "Hubungkan cabang",
    "Jika diminta, masukkan kode perangkat dari Admin Toko, lalu masuk dengan akun kasir yang ditugaskan ke cabang tersebut.",
  ],
];

export default function DownloadPage() {
  const size = (release.bytes / 1_000_000).toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
  return (
    <div className="mx-auto max-w-content px-4 pb-16 sm:px-6">
      <section className="grid items-center gap-9 border-b border-line py-10 lg:grid-cols-[4fr_5fr] lg:gap-14 lg:py-16">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-accent">
            <Monitor size={18} aria-hidden /> Windows 10 dan 11 · 64-bit
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            OMZETARA Kasir
          </h1>
          <p className="mt-4 max-w-md leading-7 text-muted">
            Catat pesanan, terima pembayaran tunai atau QRIS, dan tampilkan
            tagihan di layar pelanggan langsung dari komputer kasir.
          </p>
          <div className="mt-7">
            <WindowsDownload />
          </div>
          <p className="mt-3 text-sm text-muted">
            Versi {release.version} · {size} MB · .exe
          </p>
        </div>
        <a
          href="/downloads/kasir-windows.png"
          target="_blank"
          rel="noopener noreferrer"
          className="block overflow-hidden rounded-lg border border-line shadow-sm"
        >
          <Image
            src="/downloads/kasir-windows.png"
            width={1280}
            height={720}
            alt="Perbesar contoh katalog produk dan keranjang OMZETARA Kasir di Windows"
            className="h-auto w-full"
            unoptimized
            priority
          />
        </a>
      </section>
      <section className="py-9">
        <h2 className="text-xl font-semibold text-ink">
          Cara memasang aplikasi
        </h2>
        <ol className="mt-6 grid gap-7 md:grid-cols-3">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold leading-7 text-ink">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
          href="/panduan/admin-toko#perangkat"
        >
          Panduan aktivasi perangkat <ArrowRight size={16} aria-hidden />
        </Link>
      </section>
      <div className="border-t border-line text-sm text-muted">
        <p className="mt-5 leading-6">
          Semua file aplikasi sudah disertakan. Jika Microsoft Edge WebView2
          Runtime belum terpasang, pemasang akan mengunduhnya secara otomatis.
        </p>
        <details className="mt-4">
          <summary className="cursor-pointer font-medium text-ink">
            Periksa file unduhan
          </summary>
          <p className="mt-3 break-all">{release.name}</p>
          <p className="mt-2">SHA-256</p>
          <code className="mt-1 block select-all break-all font-mono text-xs">
            {release.sha256}
          </code>
        </details>
      </div>
    </div>
  );
}
