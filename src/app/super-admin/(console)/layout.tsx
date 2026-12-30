import {EventSkin, EventSignature} from "@/components/event-skin";
import {HolidayNotice} from "@/components/holiday-notice";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ScrollText,
  Banknote,
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  CalendarDays,
  ContactRound,
  Package,
  ShoppingBag,
  ServerCog,
  Settings,
  ShieldCheck,
  Tag,
  Wallet,
  Wrench,
} from "lucide-react";
import { BrandWordmark } from "@/components/brand";
import { requireSuperAdmin } from "@/lib/auth";
import { signOutAction } from "@/app/auth-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Platform", template: "%s · OMZETARA Platform" },
  robots: { index: false, follow: false },
};

const NAV = [
  { href: "/super-admin/omzeshop", label: "OMZESHOP", icon: ShoppingBag },
  { href: "/super-admin/bio", label: "Bio & tautan", icon: Tag },
  { href: "/super-admin", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/super-admin/api", label: "Akses aplikasi", icon: ServerCog },
  { href: "/super-admin/tenants", label: "Tenant", icon: Building2 },
  { href: "/super-admin/broadcasts", label: "Pengumuman", icon: Megaphone },
  { href: "/super-admin/plans", label: "Paket", icon: Package },
  { href: "/super-admin/promotions", label: "Promosi", icon: Tag },
  { href: "/super-admin/licenses", label: "Lisensi", icon: CreditCard },
  { href: "/super-admin/finance", label: "Keuangan", icon: Wallet },
  { href: "/super-admin/withdrawals", label: "Penarikan toko", icon: Banknote },
  { href: "/super-admin/merchant", label: "Merchant & pembayaran", icon: CreditCard },
  { href: "/super-admin/prospek", label: "Prospek UMKM", icon: ContactRound },
  { href: "/super-admin/event", label: "Tema event", icon: CalendarDays },
  { href: "/super-admin/platform", label: "Dana & promo platform", icon: Wallet },
  { href: "/super-admin/audit", label: "Audit", icon: ScrollText },
  { href: "/super-admin/maintenance", label: "Pemeliharaan", icon: Wrench },
  { href: "/super-admin/settings", label: "Pengaturan", icon: Settings },
];

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const session = await requireSuperAdmin();
  return (
    <EventSkin area="admin" className="min-h-dvh bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandWordmark compact /><EventSignature />
            <span className="rounded border border-line bg-paper px-1.5 py-0.5 text-2xs font-medium uppercase tracking-wider text-muted">
              Platform
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 text-2xs text-muted sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-positive" /> MFA aktif
            </span>
            <span className="max-w-[180px] truncate text-2xs text-muted">{session.user.email}</span>
            <form action={signOutAction}>
              <button type="submit" className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-2xs font-medium text-muted hover:bg-paper hover:text-ink">
                <LogOut className="h-3 w-3" /> Keluar
              </button>
            </form>
          </div>
        </div>
        <nav className="mx-auto max-w-6xl overflow-x-auto px-2">
          <div className="flex min-w-max gap-0.5">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium text-muted hover:border-line hover:text-ink"
                >
                  <Icon className="h-3.5 w-3.5" /> {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>
      <HolidayNotice staff/>
      <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
    </EventSkin>
  );
}
