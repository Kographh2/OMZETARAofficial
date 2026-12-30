import {Opening,MotionLogo} from "./brand-opening";
import {EventSkin, EventSignature} from "@/components/event-skin";
import {HolidayNotice} from "@/components/holiday-notice";
import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { BrandWordmark } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";

const navItems = [
  { href: "/features", label: "Fitur" },
  { href: "/pricing", label: "Harga" },
  { href: "/download", label: "Unduh" },
  { href: "/panduan", label: "Panduan" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Kontak" },
];

export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <EventSkin area="site" className="flex min-h-screen flex-col">
      <Opening/>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Beranda OMZETARA" className="shrink-0"><MotionLogo className="w-[clamp(112px,31vw,144px)]"/></Link>
          <nav className="hidden items-center gap-5 lg:flex" aria-label="Navigasi utama">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-muted transition-colors hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            <ButtonLink href="/login" variant="ghost" size="sm">
              Masuk
            </ButtonLink>
            <ButtonLink href="/daftar" variant="primary" size="sm">
              Coba gratis
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </ButtonLink>
          </div>
          <details className="relative lg:hidden">
            <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded border border-line bg-white text-ink [&::-webkit-details-marker]:hidden">
              <Menu className="h-4 w-4" aria-hidden />
              <span className="sr-only">Buka menu</span>
            </summary>
            <div className="absolute right-0 top-11 w-56 rounded-md border border-line bg-white p-2 shadow-lift">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="block rounded px-3 py-2 text-sm text-ink hover:bg-paper"
                >
                  {item.label}
                </Link>
              ))}
              <div className="my-1 border-t border-line" />
              <Link href="/login" className="block rounded px-3 py-2 text-sm text-ink hover:bg-paper">
                Masuk
              </Link>
              <Link
                href="/daftar"
                className="block rounded px-3 py-2 text-sm font-semibold text-accent hover:bg-paper"
              >
                Coba gratis
              </Link>
            </div>
          </details>
        </div>
      </header>

      <HolidayNotice/>
      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-content gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <BrandWordmark /><EventSignature />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              Aplikasi kasir dan pemesanan mandiri untuk UMKM Indonesia. Urusan jualan,
              beres.
            </p>
          </div>
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted">Produk</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="text-ink hover:text-accent" href="https://www.omzetara.biz.id/">Beranda OMZETARA</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/features">Fitur</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/pricing">Harga</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/download">Unduh aplikasi</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/status">Status layanan</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/panduan">Panduan</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/faq">FAQ</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/contact">Kontak</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted">Legal</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="text-ink hover:text-accent" href="/terms">Ketentuan Layanan</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/privacy">Kebijakan Privasi</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/subscription-policy">Lisensi & Langganan</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/refund-policy">Refund & Pembatalan</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted">Kebijakan lain</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="text-ink hover:text-accent" href="/acceptable-use">Penggunaan yang Dapat Diterima</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/scanner-policy">Kebijakan Perangkat Pemindai</Link></li>
              <li><Link className="text-ink hover:text-accent" href="/data-processing">Pemberitahuan Pemrosesan Data</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted sm:px-6">
            <p>© {new Date().getFullYear()} OMZETARA. Seluruh hak dilindungi.</p>
            <p>Ketentuan, privasi, dan kebijakan berlaku sejak 13 Desember 2026.</p>
          </div>
        </div>
      </footer>
    </EventSkin>
  );
}
