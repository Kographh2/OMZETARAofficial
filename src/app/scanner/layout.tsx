import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BrandWordmark } from "@/components/brand";
import { OfflineStatusIndicator } from "@/components/offline-status";

export const metadata: Metadata = {
  title: { default: "Scanner OMZETARA", template: "%s · Scanner OMZETARA" },
  description: "Scanner kode pesanan OMZETARA untuk perangkat toko.",
  manifest: "/scanner-manifest.webmanifest",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0B1F44",
};

export default function ScannerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-ink text-white">
      <OfflineStatusIndicator
        tone="dark"
        label="Scanner offline"
        hint="Pemindaian tidak dapat dikirim sampai koneksi kembali. Jangan tutup halaman."
      />
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 py-4">
        <BrandWordmark compact tone="light" href="/scanner" />
        <span className="rounded-full border border-white/20 px-2 py-0.5 text-2xs uppercase tracking-wider text-white/70">
          Scanner
        </span>
      </header>
      <main className="mx-auto w-full max-w-md px-4 pb-10">{children}</main>
      <footer className="mx-auto w-full max-w-md px-4 pb-6 text-center text-2xs leading-5 text-white/50">
        Kamera memerlukan HTTPS. Jangan tutup ponsel saat sesi scanning berlangsung.
      </footer>
    </div>
  );
}
