import { pageMetadata } from "@/lib/public-search";
﻿import Link from "next/link";
import { ArrowRight, ShoppingCart, Store } from "lucide-react";

export const metadata = pageMetadata("/panduan");

const roles = [
  {
    href: "/panduan/kasir",
    title: "Kasir",
    icon: ShoppingCart,
    description: "Buka kasir, catat pesanan, terima pembayaran tunai atau QRIS, lalu periksa status pesanan.",
  },
  {
    href: "/panduan/admin-toko",
    title: "Admin Toko",
    icon: Store,
    description: "Siapkan cabang dan produk, undang staf, hubungkan perangkat, lalu periksa laporan penjualan.",
  },
];

export default function Guides() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Panduan OMZETARA</h1>
      <p className="mt-3 text-muted">Pilih panduan bergambar sesuai peran Anda di toko.</p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {roles.map(({href, title, icon: Icon, description}) => (
          <Link key={href} href={href} className="group flex flex-col items-start rounded-lg border border-line bg-white p-6 hover:border-accent focus-visible:outline-accent sm:p-8">
            <Icon className="mb-6 text-accent" size={28} aria-hidden />
            <h2 className="text-2xl font-semibold text-ink">{title}</h2>
            <p className="mb-7 mt-2 flex-1 leading-7 text-muted">{description}</p>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-accent group-hover:underline">
              Buka panduan {title} <ArrowRight size={16} aria-hidden />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
