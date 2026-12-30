"use client";
import {Gift} from "lucide-react";
import {EventSkin, EventSignature} from "@/components/event-skin";
import {HolidayNotice} from "@/components/holiday-notice";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChevronRight,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MonitorSmartphone,
  Tv,
  PackageSearch,
  QrCode,
  Settings,
  ShoppingCart,
  Tags,
  Users,
  X,
} from "lucide-react";
import {Opening, MotionLogo} from "./brand-opening";
import { BrandWordmark } from "@/components/brand";
import { OfflineStatusIndicator } from "@/components/offline-status";
import { PosOfflineQueueSync } from "@/components/pos-offline-queue-sync";
import { NoticeFromQuery } from "@/components/ui/notice";
import { cn, initials } from "@/lib/utils";
import { signOutAction } from "@/app/auth-actions";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean; cashierHidden?: boolean };
type NavGroup = { label: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { href: "/dashboard", label: "Ringkasan", icon: LayoutDashboard },
      { href: "/pos", label: "Kasir", icon: ShoppingCart, cashierHidden: false },
      { href: "/survei",label:"Survei pelanggan",icon: Gift,adminOnly:true },
      { href: "/points", label: "Poin pelanggan", icon: Gift },
      { href: "/orders", label: "Pesanan", icon: ClipboardList },
      { href: "/scanner", label: "Pemindai", icon: QrCode },
      { href: "/broadcasts", label: "Pesan", icon: Megaphone },
    ],
  },
  {
    label: "Menu & stok",
    items: [
      { href: "/products", label: "Produk", icon: Boxes, adminOnly: true },
      { href: "/categories", label: "Kategori", icon: Tags, adminOnly: true },
      { href: "/inventory", label: "Inventaris", icon: PackageSearch, adminOnly: true },
    ],
  },
  {
    label: "Toko",
    items: [
      { href: "/branches", label: "Cabang", icon: Building2, adminOnly: true },
      { href: "/staff", label: "Staf", icon: Users, adminOnly: true },
      { href: "/pembayaran", label: "Metode pembayaran", icon: CreditCard, adminOnly: true },
      { href: "/applications", label: "Desktop & tablet", icon: MonitorSmartphone, adminOnly: true },
      { href: "/operasional", label: "Bahan & laba", icon: BarChart3, adminOnly: true },
      { href: "/antrean", label: "Antrean & layar", icon: Tv, adminOnly: true },
      { href: "/devices", label: "Perangkat", icon: MonitorSmartphone, adminOnly: true },
      { href: "/reports", label: "Laporan", icon: BarChart3, adminOnly: true },
      { href: "/finance", label: "Keuangan", icon: CreditCard, adminOnly: true },
      { href: "/lisensi", label: "Paket lisensi", icon: CreditCard, adminOnly: true },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      { href: "/settings", label: "Pengaturan toko", icon: Settings, adminOnly: true },
      { href: "/panduan", label: "Panduan", icon: BookOpen },
    ],
  },
];

export interface AppShellTenant {
  id: string;
  userId: string;
  name: string;
  slug: string;
  role: "tenant_admin" | "cashier";
  isAdmin: boolean;
  userName: string | null;
  userEmail: string | null;
  access: {
    state: string;
    canWrite: boolean;
    canOrder: boolean;
    daysLeft: number | null;
    message: string;
  };
  planName: string | null;
}

export function AppShell({
  tenant,
  children,
}: {
  tenant: AppShellTenant;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || tenant.isAdmin).map(item =>
      item.href === "/panduan"
        ? { ...item, href: tenant.isAdmin ? "/panduan/admin-toko" : "/panduan/kasir" }
        : item
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <EventSkin area="desk" className="min-h-screen bg-paper lg:grid lg:grid-cols-[240px_1fr]">
      <Opening/>
      <PosOfflineQueueSync tenantId={tenant.id} cashierId={tenant.userId} />
      <OfflineStatusIndicator hint="Transaksi tunai disimpan di perangkat ini dan dikirim otomatis setelah koneksi kembali. QRIS tidak tersedia saat offline." />
      <aside className="hidden border-r border-line bg-white lg:flex lg:min-h-screen lg:flex-col">
        <div className="flex h-16 items-center border-b border-line px-4">
          <Link href="/" aria-label="OMZETARA"><MotionLogo className="w-32"/></Link>
        </div>
        <div className="border-b border-line px-3 py-3">
          <p className="truncate text-sm font-semibold text-ink" title={tenant.name}>{tenant.name}</p>
          <p className="mt-0.5 text-2xs text-muted">
            {tenant.role === "tenant_admin" ? "Admin toko" : "Kasir"}
            {tenant.planName ? ` · ${tenant.planName}` : ""}
          </p>
        </div>
        <EventSignature /><nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Navigasi utama">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="px-2 pb-1.5 text-2xs font-medium uppercase tracking-wider text-muted">{group.label}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2.5 rounded px-2 py-1.5 text-[13px] transition-colors",
                          active
                            ? "bg-ink text-white"
                            : "text-ink/80 hover:bg-paper-sunken hover:text-ink",
                        )}
                        aria-current={active ? "page" : undefined}
                      >
                        <item.icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <LicenseNote access={tenant.access} />
          <div className="mt-3 flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper-sunken text-xs font-semibold text-ink">
              {initials(tenant.userName || tenant.userEmail)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">{tenant.userName || "Pengguna"}</p>
              <p className="truncate text-2xs text-muted">{tenant.userEmail}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded p-1.5 text-muted hover:bg-paper-sunken hover:text-ink"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between px-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="rounded p-2 text-ink hover:bg-paper-sunken"
                aria-label="Buka navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Link href="/" aria-label="OMZETARA"><MotionLogo className="w-32"/></Link>
            </div>
            <Link href="/pos" className="rounded border border-line px-2.5 py-1.5 text-xs font-medium text-ink">
              Kasir
            </Link>
          </div>
        </header>

        {!tenant.access.canWrite ? (
          <div className="border-b border-warning/30 bg-warningSoft px-4 py-2 text-xs leading-5 text-warning">
            <span className="font-semibold">Mode terbatas:</span> {tenant.access.message}
          </div>
        ) : null}

      <div className="lg:hidden"><EventSignature /></div><HolidayNotice staff/>
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:py-8">
            <NoticeFromQuery />
            {children}
          </div>
        </main>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40"
            aria-label="Tutup navigasi"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[270px] flex-col bg-white shadow-lift">
            <div className="flex h-14 items-center justify-between border-b border-line px-3">
              <BrandWordmark />
              <button
                type="button"
                className="rounded p-2 text-muted hover:bg-paper-sunken"
                onClick={() => setOpen(false)}
                aria-label="Tutup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-line px-4 py-3">
              <p className="truncate text-sm font-semibold text-ink">{tenant.name}</p>
              <p className="text-2xs text-muted">
                {tenant.role === "tenant_admin" ? "Admin toko" : "Kasir"}
                {tenant.planName ? ` · ${tenant.planName}` : ""}
              </p>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Navigasi seluler">
              {groups.map((group) => (
                <div key={group.label} className="mb-3">
                  <p className="px-2 pb-1 text-2xs font-medium uppercase tracking-wider text-muted">{group.label}</p>
                  {group.items.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex items-center justify-between rounded px-2 py-2 text-sm",
                          active ? "bg-ink text-white" : "text-ink/80 hover:bg-paper-sunken",
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <item.icon className="h-4 w-4" />
                          {item.label}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 opacity-50" />
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="border-t border-line p-3">
              <LicenseNote access={tenant.access} />
              <form action={signOutAction} className="mt-3">
                <button
                  type="submit"
                  className="flex w-full items-center gap-2 rounded px-2 py-2 text-sm text-ink hover:bg-paper-sunken"
                >
                  <LogOut className="h-4 w-4" /> Keluar
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </EventSkin>
  );
}

function LicenseNote({ access }: { access: AppShellTenant["access"] }) {
  const tone =
    access.state === "active"
      ? "text-positive"
      : access.state === "grace"
        ? "text-warning"
        : "text-danger";
  const label =
    access.state === "active"
      ? "Aktif"
      : access.state === "grace"
        ? "Masa tenggang"
        : access.state === "read_only"
          ? "Hanya baca"
          : access.state === "suspended"
            ? "Ditangguhkan"
            : access.state === "blocked"
              ? "Diblokir"
              : "Tidak tersedia";
  return (
    <div className="rounded border border-line bg-paper px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs text-muted">Lisensi</span>
        <span className={cn("text-2xs font-semibold", tone)}>{label}</span>
      </div>
      {access.daysLeft !== null ? (
        <p className="mt-0.5 text-2xs text-muted">
          {access.daysLeft > 0 ? `${access.daysLeft} hari tersisa` : "Perlu perpanjangan"}
        </p>
      ) : null}
    </div>
  );
}
