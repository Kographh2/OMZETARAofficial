import { MaintenanceWatch } from "@/components/maintenance";
import { origin } from "@/lib/public-search";
import type { Metadata, Viewport } from "next";
import { PublicOfflineQueueSync } from "@/components/public-offline-queue-sync";
import { ServiceWorkerRegistrar } from "@/components/service-worker-registrar";
import "./globals.css";

export const metadata: Metadata = {
  authors:[{name:"OMZETARRA",url:"https://omzetara.biz.id/contact"}],publisher:"OMZETARA",
  metadataBase: new URL(origin),
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? {"msvalidate.01":process.env.BING_SITE_VERIFICATION} : undefined,
  },
  title: {
    default: "OMZETARA — Urusan jualan, beres.",
    template: "%s — OMZETARA",
  },
  description:
    "OMZETARA adalah aplikasi kasir dan pemesanan mandiri untuk UMKM Indonesia. Kelola produk, pesanan, staf, dan laporan dalam satu tempat.",
  applicationName: "OMZETARA",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48 64x64 128x128 256x256", type: "image/x-icon" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "OMZETARA",
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    title: "OMZETARA — Urusan jualan, beres.",
    description:
      "Aplikasi kasir, pemesanan mandiri, dan laporan untuk UMKM Indonesia.",
    type: "website",
    locale: "id_ID",
    siteName: "OMZETARA",
    images: [
      {
        url: "/brand/omzetara-og.png",
        width: 1200,
        height: 630,
        alt: "OMZETARA — Urusan jualan, beres.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OMZETARA — Urusan jualan, beres.",
    description: "Aplikasi kasir, pemesanan mandiri, dan laporan untuk UMKM Indonesia.",
    images: ["/brand/omzetara-og.png"],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1F44",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        {children}
        <MaintenanceWatch />
        <PublicOfflineQueueSync />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
