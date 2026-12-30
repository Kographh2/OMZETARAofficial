import {EventSkin, EventSignature} from "@/components/event-skin";
import {HolidayNotice} from "@/components/holiday-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { Clock, MapPin, Store } from "lucide-react";
import { OfflineStatusIndicator } from "@/components/offline-status";
import { StorefrontBrandMark } from "@/components/storefront-brand";
import { ThemeStyle } from "@/components/theme-style";
import { NoticeFromQuery } from "@/components/ui/notice";
import { getAssetUrl } from "@/lib/storage";
import { resolveStorefrontBrand } from "@/lib/storefront-brand";
import { getPublicStore, normalizeSlug } from "@/lib/storefront";
import { DAY_LABELS } from "@/lib/tenant-defaults";
import { PublicOrderClient } from "./public-order-client";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicStore(slug);
  if (result.status !== "ok") {
    return { title: "Toko tidak tersedia", robots: { index: false, follow: false } };
  }
  return {
    title: `Pesan di ${result.store.tenant.name}`,
    description: result.store.tenant.description || `Menu dan pemesanan ${result.store.tenant.name}.`,
    robots: { index: true, follow: true },
  };
}

export default async function PublicStorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const normalized = normalizeSlug(slug);
  const result = await getPublicStore(normalized);

  if (result.status !== "ok") {
    return (
      <div className="flex min-h-screen flex-col bg-paper">
          <header className="border-b border-line bg-white">
            <div className="mx-auto flex h-14 max-w-[1000px] items-center px-4">
              <span className="text-sm font-semibold tracking-tight text-ink">Pemesanan online</span>
            </div>
          </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-md rounded border border-line bg-white p-8 text-center shadow-panel">
            <Store className="mx-auto h-6 w-6 text-muted" />
            <h1 className="mt-3 text-lg font-semibold text-ink">Toko tidak tersedia</h1>
            <p className="mt-2 text-sm leading-6 text-muted">{result.reason}</p>
            <p className="mt-4 text-xs leading-5 text-muted">
              Periksa kembali tautan atau QR yang Anda gunakan. Jika masalah berlanjut, hubungi
              pengelola toko.
            </p>
            <Link href="/" className="mt-5 inline-block text-xs font-medium text-accent hover:underline">
              Tentang OMZETARA
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { store } = result;
  const logoUrl = getAssetUrl(store.customization?.logo_path);
  const bannerUrl = getAssetUrl(store.customization?.banner_path);
  const brand = resolveStorefrontBrand({
    tenantName: store.tenant.name,
    planCode: store.plan?.code ?? null,
    logoUrl,
  });
  const openDays = store.settings.open_days.map((day) => DAY_LABELS[day]).join(", ");

  return (
    <EventSkin area="store" className="storefront min-h-screen bg-paper">
      <ThemeStyle customization={store.customization} />
      <OfflineStatusIndicator
        label="Mode offline"
        hint="Pesanan tunai disimpan di perangkat dan dikirim saat internet kembali. QRIS tidak tersedia."
        className="bottom-20 sm:bottom-4"
      />
      <NoticeFromQuery />
      <header className="sticky top-0 z-40 px-3 pt-3">
        <div className="liquid-glass relative mx-auto flex h-12 max-w-[1000px] items-center justify-between overflow-hidden rounded-full px-3">
          <StorefrontBrandMark brand={brand} compact />
          <div className="flex items-center gap-2">
            <span className="hidden text-2xs font-medium text-muted sm:inline">
              Pemesanan online
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-medium ${
                store.orderingOpen
                  ? "bg-positiveSoft/90 text-positive"
                  : "bg-warningSoft/90 text-warning"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  store.orderingOpen ? "bg-positive" : "bg-warning"
                }`}
                aria-hidden
              />
              {store.orderingOpen ? "Menerima pesanan" : "Tutup sementara"}
            </span>
          </div>
        </div>
      </header>

      {bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bannerUrl} alt="" className="h-32 w-full object-cover sm:h-44" />
      ) : null}

      <div data-store-mast className="border-b border-line bg-white">
        <div className="mx-auto max-w-[1000px] px-4 py-4">
          <div className="flex items-start gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={`Logo ${store.tenant.name}`} className="h-12 w-12 rounded border border-line object-cover" />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-line bg-paper text-sm font-semibold text-ink">
                {store.tenant.name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="text-lg font-semibold tracking-tight text-ink">{store.tenant.name}</h1>
              {store.tenant.description ? (
                <p className="mt-0.5 text-xs leading-5 text-muted">{store.tenant.description}</p>
              ) : null}
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {store.settings.open_time}–{store.settings.close_time} WIB</span>
                <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {openDays}</span>
              </div>
            </div>
          </div>
          <EventSignature />
        </div>
      </div>

      <HolidayNotice initial={Date.now()}/>
      <main className="mx-auto max-w-[1000px] px-4 py-4 sm:py-5">
        <PublicOrderClient store={store} initialTime={Date.now()} />
      </main>

      <footer className="border-t border-line bg-white py-5">
        <div className="mx-auto max-w-[1000px] px-4 text-center text-2xs leading-5 text-muted">
          {brand.showPlatformLogo ? (
            <>
              <p>Pesanan dibuat melalui OMZETARA. Harga dan total dihitung ulang oleh server.</p>
              <p className="mt-1">Pembayaran tidak otomatis dianggap lunas hanya karena pesanan terkirim.</p>
            </>
          ) : (
            <>
              <p>
                © {new Date().getFullYear()} {brand.brandName}. Harga dan total dihitung ulang oleh server.
              </p>
              <p className="mt-1">Pembayaran tidak otomatis dianggap lunas hanya karena pesanan terkirim.</p>
            </>
          )}
        </div>
      </footer>
    </EventSkin>
  );
}
