import type { Metadata } from "next";
import { legalDocuments } from "@/content/legal";

export const origin = "https://www.omzetara.biz.id";
export const preview = process.env.VERCEL_ENV === "preview";
export const publicPages = {
  "/": [
    "Aplikasi Kasir (POS) untuk UMKM Indonesia",
    "Situs resmi OMZETARA, aplikasi kasir untuk toko, warung, dan kafe. Terima pesanan lewat QR, catat penjualan tunai dan QRIS, serta pantau stok dan laba harian.",
  ],
  "/features": [
    "Fitur Kasir, Pemesanan QR dan Stok",
    "Lihat cara kerja aplikasi kasir OMZETARA untuk transaksi tunai dan QRIS, pesanan mandiri, shift kasir, stok bahan baku, dan laporan laba.",
  ],
  "/pricing": [
    "Harga dan Paket Aplikasi Kasir",
    "Bandingkan paket OMZETARA untuk kasir, pemesanan mandiri, staf, cabang, dan laporan. Hubungi admin untuk aktivasi lisensi.",
  ],
  "/download": [
    "Unduh Aplikasi Kasir untuk Windows",
    "Unduh installer resmi OMZETARA Kasir untuk Windows 10 dan 11 64-bit. Ikuti panduan pemasangan dan hubungkan perangkat ke cabang toko.",
  ],
  "/panduan": [
    "Panduan Penggunaan Aplikasi Kasir",
    "Pilih panduan kasir atau admin toko OMZETARA. Ikuti langkah dari menyiapkan toko sampai mencatat transaksi dan memeriksa laporan.",
  ],
  "/panduan/kasir": [
    "Panduan Kasir dan Pembayaran",
    "Pelajari cara membuka kasir OMZETARA, mencatat pesanan, menerima tunai dan QRIS, serta memeriksa status pembayaran.",
  ],
  "/panduan/admin-toko": [
    "Panduan Admin Toko dan Cabang",
    "Siapkan cabang, produk, stok dan staf. Pelajari cara menghubungkan perangkat kasir serta memeriksa laporan penjualan OMZETARA.",
  ],
  "/faq": [
    "Pertanyaan Umum tentang Aplikasi Kasir",
    "Temukan jawaban tentang uji coba, lisensi, perangkat, QRIS, pesanan online, pemindai, dan ekspor data OMZETARA.",
  ],
  "/contact": [
    "Kontak dan Bantuan",
    "Hubungi tim OMZETARA untuk memilih paket, mengaktifkan perangkat kasir, atau meminta bantuan operasional, privasi, dan keamanan.",
  ],
  "/bio": [
    "Tautan Resmi",
    "Temukan situs resmi, Instagram dan WhatsApp Admin OMZETARA.",
  ],
} as const;
export const policies = [
  "terms",
  "privacy",
  "acceptable-use",
  "data-processing",
  "refund-policy",
  "scanner-policy",
  "subscription-policy",
] as const;

export function pageMetadata(
  path: keyof typeof publicPages | `/${(typeof policies)[number]}`,
): Metadata {
  const doc = legalDocuments[path.slice(1)];
  const [label, description] = publicPages[
    path as keyof typeof publicPages
  ] ?? [doc.title, doc.summary];
  const title = path === "/" ? "OMZETARA – " + label : label + " | OMZETARA";
  const url = origin + path;
  const image = origin + "/brand/omzetara-og.png";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: preview
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
        },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: "id_ID",
      siteName: "OMZETARA",
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: "OMZETARA — Urusan jualan, beres.",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
