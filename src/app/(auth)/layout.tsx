import Link from "next/link";
import { Suspense } from "react";
import {Opening,MotionLogo} from "@/components/brand-opening";
import { Tagline } from "@/components/brand";
import { NoticeFromQuery } from "@/components/ui/notice";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Suspense fallback={null}>
        <NoticeFromQuery />
      </Suspense>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-content items-center justify-between px-4 sm:px-6">
          <Opening/><Link href="/" aria-label="OMZETARA"><MotionLogo className="w-[clamp(104px,32vw,144px)]"/></Link>
          <Link href="/" className="text-sm text-muted hover:text-ink">
            Kembali ke situs
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="grid w-full max-w-content gap-10 lg:grid-cols-[1fr_460px] lg:items-center">
          <div className="hidden lg:block">
            <p className="eyebrow">Ruang kerja toko</p>
            <h1 className="mt-3 max-w-lg text-balance text-3xl font-semibold tracking-tight text-ink">
              Satu tempat untuk kasir, pesanan, dan laporan toko.
            </h1>
            <Tagline className="mt-3" />
            <ul className="mt-7 space-y-3 text-sm text-ink/80">
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                Admin toko mengatur menu, staf, dan laporan.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                Kasir melayani transaksi sesuai kewenangan.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                Pelanggan memesan mandiri lewat QR toko.
              </li>
            </ul>
            <div className="mt-10 rounded border border-line bg-white p-4">
              <p className="text-xs leading-6 text-muted">
                Data setiap toko dipisahkan. Hak akses diperiksa di server dan database,
                bukan hanya di tampilan.
              </p>
            </div>
          </div>
          <div className="w-full">{children}</div>
        </div>
      </main>
      <footer className="border-t border-line bg-white py-4">
        <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-2 px-4 text-xs text-muted sm:px-6">
          <p>© {new Date().getFullYear()} OMZETARA</p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-ink">Privasi</Link>
            <Link href="/terms" className="hover:text-ink">Ketentuan</Link>
            <Link href="/contact" className="hover:text-ink">Bantuan</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
