import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";
import { BrandWordmark } from "@/components/brand";

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-content items-center px-4 sm:px-6">
          <BrandWordmark />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-panel sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-paper-sunken text-muted">
            <CloudOff className="h-5 w-5" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
            Koneksi sedang terputus
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Halaman ini dibuka dari penyimpanan perangkat. Transaksi kasir dan pesanan
            pelanggan yang dibuat saat offline akan dikirim otomatis setelah koneksi
            pulih.
          </p>
          <ul className="mt-4 space-y-2 text-xs leading-5 text-muted">
            <li>• QRIS tidak tersedia saat offline.</li>
            <li>• Pembayaran tunai dicatat sebagai transaksi menunggu sinkronisasi.</li>
            <li>• Jangan membersihkan data peramban sebelum antrean terkirim.</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 rounded bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-ink-700"
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Coba muat ulang
            </Link>
            <Link
              href="/"
              className="inline-flex items-center rounded border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Beranda
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
