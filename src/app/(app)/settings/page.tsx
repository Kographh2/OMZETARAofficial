import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, ImagePlus, KeyRound, Save } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { CopyLink } from "@/components/copy-link";
import { requireTenantContext } from "@/lib/tenant";
import { getAssetUrl } from "@/lib/storage";
import { publicOrderUrl, CURATED_GOOGLE_FONTS } from "@/lib/config";
import { DAY_LABELS } from "@/lib/tenant-defaults";
import { formatDateTime, formatIDR } from "@/lib/utils";
import { PLATFORM_FEE_IDR } from "@/lib/orders/totals";
import { licenseStatusLabel } from "@/lib/licensing";
import { saveCustomizationAction, saveTenantSettingsAction } from "@/app/(app)/settings-actions";
import { StoreLocationSync } from "@/app/(app)/settings/store-location-sync";

export const metadata: Metadata = { title: "Pengaturan toko" };

export default async function SettingsPage() {
  const context = await requireTenantContext();
  if (!context.isAdmin) return <p className="text-sm text-muted">Halaman ini hanya untuk admin toko.</p>;
  const settings = context.settings!;
  const customization = context.customization;
  const storeUrl = publicOrderUrl(context.tenant.slug);
  const logoUrl = getAssetUrl(customization?.logo_path);
  const bannerUrl = getAssetUrl(customization?.banner_path);
  const canWrite = context.access.canWrite;

  return (
    <>
      <PageHeader
        title="Pengaturan toko"
        description="Identitas, operasional, penerimaan pesanan, dan tampilan halaman pelanggan."
        actions={
          <>
            <ButtonLink href="/applications#qris" variant="secondary">QRIS aplikasi</ButtonLink>
            <ButtonLink href={`/order/${context.tenant.slug}`} external variant="secondary">
              <ExternalLink className="h-4 w-4" /> Lihat toko
            </ButtonLink>
          </>
        }
      />

      {!canWrite ? <Alert tone="warning" className="mb-4">{context.access.message} Perubahan dinonaktifkan.</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card id="informasi">
            <CardHeader title="Informasi toko" description="Nama dan deskripsi tampil pada halaman pemesanan." />
            <form action={saveTenantSettingsAction} className="space-y-4 p-4">
              <Field label="Nama toko" htmlFor="name">
                <input id="name" name="name" required maxLength={80} defaultValue={context.tenant.name} className="input-base" />
              </Field>
              <Field label="Deskripsi" htmlFor="description" help="Maksimal 400 karakter.">
                <textarea id="description" name="description" rows={2} maxLength={400} defaultValue={context.tenant.description ?? ""} className="input-base resize-y" />
              </Field>
              <div className="rounded border border-line bg-paper px-3 py-2">
                <p className="text-2xs uppercase tracking-wider text-muted">Tautan pesanan</p>
                <p className="mt-1 break-all text-xs text-ink">{storeUrl}</p>
                <div className="mt-2 flex gap-2">
                  <CopyLink value={storeUrl} />
                </div>
                <p className="mt-1.5 text-2xs leading-4 text-muted">Slug saat ini: <span className="font-medium">{context.tenant.slug}</span>. Perubahan slug belum tersedia dari antarmuka.</p>
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold text-ink">Operasional</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Field label="Jam buka" htmlFor="openTime">
                    <input id="openTime" name="openTime" type="time" required defaultValue={settings.open_time.slice(0, 5)} className="input-base" />
                  </Field>
                  <Field label="Jam tutup" htmlFor="closeTime">
                    <input id="closeTime" name="closeTime" type="time" required defaultValue={settings.close_time.slice(0, 5)} className="input-base" />
                  </Field>
                </div>
                <fieldset className="mt-3">
                  <legend className="label-base">Hari buka</legend>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                    {Object.entries(DAY_LABELS).map(([day, label]) => (
                      <label key={day} className="flex items-center gap-1.5 rounded border border-line bg-white px-2 py-1.5 text-xs text-ink">
                        <input type="checkbox" name="openDays" value={day} defaultChecked={settings.open_days.includes(Number(day))} className="h-3.5 w-3.5" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold text-ink">Pajak & biaya</h3>
                <div className="mt-3 rounded border border-line bg-paper px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-2xs uppercase tracking-wider text-muted">Pajak penjualan</p>
                      <p className="mt-1 text-sm font-medium text-ink">
                        {settings.tax_enabled
                          ? `${settings.tax_name} ${Number(settings.tax_percent)}%`
                          : "Nonaktif (default 0%)"}
                      </p>
                    </div>
                    <Badge tone={settings.tax_enabled ? "info" : "neutral"}>
                      {settings.tax_enabled ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-2xs leading-4 text-muted">
                    Biaya platform {formatIDR(PLATFORM_FEE_IDR)} per transaksi berhasil dipotong dari pendapatan toko, bukan ditambahkan ke total pelanggan.
                  </p>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="taxEnabled" defaultChecked={settings.tax_enabled} className="h-4 w-4" />
                    Aktifkan pajak
                  </label>
                  <Field label="Nama pajak" htmlFor="taxName">
                    <input id="taxName" name="taxName" defaultValue={settings.tax_name} className="input-base" />
                  </Field>
                  <Field label="Persentase pajak (%)" htmlFor="taxPercent" help="Berlaku hanya jika pajak diaktifkan. Default 0%.">
                    <input id="taxPercent" name="taxPercent" type="number" min={0} max={100} step="0.01" defaultValue={Number(settings.tax_percent)} className="input-base" />
                  </Field>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="serviceChargeEnabled" defaultChecked={settings.service_charge_enabled} className="h-4 w-4" />
                    Aktifkan service charge
                  </label>
                  <Field label="Mode service charge" htmlFor="serviceChargeMode">
                    <select id="serviceChargeMode" name="serviceChargeMode" defaultValue={settings.service_charge_mode ?? "percent"} className="input-base">
                      <option value="percent">Persentase</option>
                      <option value="amount">Nominal</option>
                    </select>
                  </Field>
                  <Field label={settings.service_charge_mode === "amount" ? "Nominal service (Rp)" : "Service charge (%)"} htmlFor="serviceChargeValue" help="Default Rp0 / 0% bila tidak diaktifkan.">
                    <input id="serviceChargeValue" name="serviceChargeValue" type="number" min={0} step="0.01" defaultValue={Number(settings.service_charge_value ?? settings.service_charge_percent)} className="input-base" />
                  </Field>
                  <Field label="Minimum pesanan (Rp)" htmlFor="minOrderIdr" help="Berlaku untuk pemesanan pelanggan.">
                    <input id="minOrderIdr" name="minOrderIdr" type="number" min={0} step={1} defaultValue={settings.min_order_idr} className="input-base" />
                  </Field>
                </div>
                <p className="mt-2 text-2xs leading-4 text-muted">
                  Cabang dapat memiliki override pajak/service sendiri lihat{" "}
                  <Link className="font-medium text-ink underline" href="/settings/branches">Pengaturan cabang</Link>. Admin cabang hanya dapat mengubah cabangnya bila diizinkan.
                </p>
                <div className="mt-3 rounded border border-dashed border-line bg-paper p-3">
                  <p className="text-xs font-medium text-ink">Alat bantu keuangan</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link className="rounded border border-line bg-white px-2.5 py-1.5 text-2xs font-medium text-ink" href="/settings/hpp">
                      Kalkulator HPP
                    </Link>
                    <Link className="rounded border border-line bg-white px-2.5 py-1.5 text-2xs font-medium text-ink" href="/settings/calculators">
                      Kalkulator keuangan
                    </Link>
                  </div>
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold text-ink">Pemesanan pelanggan</h3>
                <div className="mt-3 space-y-2">
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="orderingEnabled" defaultChecked={context.tenant.ordering_enabled} className="mt-0.5 h-4 w-4" />
                    <span>Aktifkan tautan pemesanan publik</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="acceptOrders" defaultChecked={settings.accept_orders} className="mt-0.5 h-4 w-4" />
                    <span>Terima pesanan baru saat jam buka</span>
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {([
                    ["allowDineIn", "Dine-in", settings.allow_dine_in],
                    ["allowTakeaway", "Bawa pulang", settings.allow_takeaway],
                    ["allowPickup", "Ambil", settings.allow_pickup],
                  ] as const).map(([name, label, checked]) => (
                    <label key={name} className="flex items-center gap-1.5 rounded border border-line bg-white px-2 py-1.5 text-xs text-ink">
                      <input type="checkbox" name={name} defaultChecked={checked} className="h-3.5 w-3.5" /> {label}
                    </label>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="customerNameRequired" defaultChecked={settings.customer_name_required} className="mt-0.5 h-4 w-4" />
                    <span>Nama pelanggan wajib <span className="text-2xs text-muted">(formulir saat ini tetap meminta nama)</span></span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="customerPhoneRequired" defaultChecked={settings.customer_phone_required} className="mt-0.5 h-4 w-4" />
                    <span>Nomor HP pelanggan wajib</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="customerNotesEnabled" defaultChecked={settings.customer_notes_enabled} className="mt-0.5 h-4 w-4" />
                    <span>Izinkan catatan pelanggan</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="cashierCanDiscount" defaultChecked={settings.cashier_can_discount} className="mt-0.5 h-4 w-4" />
                    <span>Izinkan kasir memberi diskon</span>
                  </label>
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold text-ink">Pembayaran tunai & layar pelanggan</h3>
                <div className="mt-3 space-y-3">
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="cashOrdersEnabled" defaultChecked={settings.cash_orders_enabled} className="mt-0.5 h-4 w-4" />
                    <span>
                      Izinkan pembayaran tunai pada pemesanan pelanggan
                      <span className="block text-2xs leading-5 text-muted">Hanya tersedia saat lokasi pelanggan berada dalam radius toko.</span>
                    </span>
                  </label>
                  <Field
                    label="Radius lokasi tunai (meter)"
                    htmlFor="cashGeofenceRadiusM"
                    help="50–5000 meter. Gunakan radius yang wajar untuk lokasi toko."
                  >
                    <input
                      id="cashGeofenceRadiusM"
                      name="cashGeofenceRadiusM"
                      type="number"
                      min={50}
                      max={5000}
                      step={10}
                      required
                      defaultValue={settings.cash_geofence_radius_m}
                      className="input-base"
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name="customerDisplayEnabled" defaultChecked={settings.customer_display_enabled} className="mt-0.5 h-4 w-4" />
                    <span>
                      Aktifkan layar pelanggan
                      <span className="block text-2xs leading-5 text-muted">Perangkat pairing dapat membuka layar keranjang dan QRIS pelanggan.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold text-ink">Struk</h3>
                <div className="mt-3">
                  <Field label="Catatan kaki struk" htmlFor="receiptFooter">
                    <input id="receiptFooter" name="receiptFooter" maxLength={200} defaultValue={settings.receipt_footer ?? ""} className="input-base" />
                  </Field>
                </div>
              </div>

              <div className="flex justify-end border-t border-line pt-4">
                <SubmitButton disabled={!canWrite} pendingLabel="Menyimpan…">
                  <Save className="h-4 w-4" /> Simpan pengaturan
                </SubmitButton>
              </div>
            </form>
          </Card>

          <Card id="lokasi-toko">
            <CardHeader
              title="Lokasi toko"
              description="Koordinat toko dipakai untuk validasi radius pembayaran tunai. Deteksi hanya berjalan saat tombol ditekan."
            />
            <div className="p-4">
              <StoreLocationSync
                latitude={settings.store_latitude}
                longitude={settings.store_longitude}
                accuracyM={settings.store_location_accuracy_m}
                updatedAt={settings.store_location_updated_at}
                disabled={!canWrite}
                showTitle={false}
              />
            </div>
          </Card>

          <Card id="tampilan">
            <CardHeader title="Tampilan halaman pelanggan" description="Logo, banner, warna, dan font. Perubahan berlaku setelah disimpan." />
            <form action={saveCustomizationAction} className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="label-base">Logo</p>
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="Logo saat ini" className="mb-2 h-16 w-16 rounded border border-line bg-white object-contain p-1" />
                  ) : (
                    <div className="mb-2 flex h-16 w-16 items-center justify-center rounded border border-dashed border-line bg-paper text-muted">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-xs text-muted file:mr-2 file:rounded file:border file:border-line file:bg-white file:px-2 file:py-1.5 file:text-xs file:font-medium" />
                  {customization?.logo_path ? (
                    <label className="mt-1.5 flex items-center gap-1.5 text-2xs text-muted">
                      <input type="checkbox" name="removeLogo" className="h-3 w-3" /> Hapus logo
                    </label>
                  ) : null}
                </div>
                <div>
                  <p className="label-base">Banner</p>
                  {bannerUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={bannerUrl} alt="Banner saat ini" className="mb-2 h-16 w-full rounded border border-line object-cover" />
                  ) : (
                    <div className="mb-2 flex h-16 w-full items-center justify-center rounded border border-dashed border-line bg-paper text-muted">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <input name="banner" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-xs text-muted file:mr-2 file:rounded file:border file:border-line file:bg-white file:px-2 file:py-1.5 file:text-xs file:font-medium" />
                  {customization?.banner_path ? (
                    <label className="mt-1.5 flex items-center gap-1.5 text-2xs text-muted">
                      <input type="checkbox" name="removeBanner" className="h-3 w-3" /> Hapus banner
                    </label>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Warna utama" htmlFor="primaryColor">
                  <div className="flex gap-2">
                    <input type="color" aria-hidden tabIndex={-1} defaultValue={customization?.primary_color || "#0B1F44"} className="h-9 w-10 rounded border border-line bg-white p-0.5" />
                    <input id="primaryColor" name="primaryColor" required pattern="^#[0-9a-fA-F]{6}$" defaultValue={customization?.primary_color || "#0B1F44"} className="input-base" />
                  </div>
                </Field>
                <Field label="Warna aksen" htmlFor="accentColor">
                  <div className="flex gap-2">
                    <input type="color" aria-hidden tabIndex={-1} defaultValue={customization?.accent_color || "#2563EB"} className="h-9 w-10 rounded border border-line bg-white p-0.5" />
                    <input id="accentColor" name="accentColor" required pattern="^#[0-9a-fA-F]{6}$" defaultValue={customization?.accent_color || "#2563EB"} className="input-base" />
                  </div>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Mode font" htmlFor="fontMode">
                  <select id="fontMode" name="fontMode" defaultValue={customization?.font_mode ?? "default"} className="input-base">
                    <option value="default">Sistem (default)</option>
                    <option value="google">Font Google terkurasi</option>
                    <option value="custom">Unggah font sendiri</option>
                  </select>
                </Field>
                <Field label="Nama font" htmlFor="fontFamily" help="Untuk font kustom, isi nama keluarga font.">
                  <input id="fontFamily" name="fontFamily" maxLength={80} defaultValue={customization?.font_family ?? ""} className="input-base" placeholder="Contoh: Plus Jakarta Sans" />
                </Field>
              </div>
              <details className="rounded border border-line bg-paper px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-ink">Daftar font Google yang didukung</summary>
                <p className="mt-1 text-2xs leading-5 text-muted">{CURATED_GOOGLE_FONTS.map((font) => font.family).join(" · ")}</p>
              </details>
              <div>
                <p className="label-base">Unggah font (TTF/OTF)</p>
                <input name="fontFile" type="file" accept=".ttf,.otf,font/ttf,font/otf" className="block w-full text-xs text-muted file:mr-2 file:rounded file:border file:border-line file:bg-white file:px-2 file:py-1.5 file:text-xs file:font-medium" />
                {customization?.font_path ? <p className="help-base">Font kustom sudah tersimpan. Unggah baru untuk menggantinya.</p> : null}
              </div>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" name="customFontLicenseConfirmed" defaultChecked={customization?.custom_font_license_confirmed ?? false} className="mt-0.5 h-4 w-4" />
                <span>Saya memastikan memiliki lisensi yang sah untuk font yang diunggah.</span>
              </label>
              <div className="flex justify-end border-t border-line pt-4">
                <SubmitButton variant="secondary" disabled={!canWrite} pendingLabel="Menyimpan…">
                  <Save className="h-4 w-4" /> Simpan tampilan
                </SubmitButton>
              </div>
            </form>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Lisensi" description={context.plan?.name ?? "Belum ada paket"} action={<Badge tone={context.access.state === "active" ? "positive" : "warning"}>{licenseStatusLabel(context.access.licenseStatus)}</Badge>} />
            <dl className="px-4 py-3 text-xs">
              <div className="flex justify-between py-1"><dt className="text-muted">Status akses</dt><dd className="font-medium capitalize text-ink">{context.access.state.replace("_", " ")}</dd></div>
              <div className="flex justify-between py-1"><dt className="text-muted">Berlaku sampai</dt><dd className="font-medium text-ink">{formatDateTime(context.access.expiresAt)}</dd></div>
              <div className="flex justify-between py-1"><dt className="text-muted">Hari tersisa</dt><dd className="font-medium text-ink">{context.access.daysLeft ?? "—"}</dd></div>
              <div className="flex justify-between py-1"><dt className="text-muted">Paket</dt><dd className="font-medium text-ink">{formatIDR(context.plan?.price_idr ?? 0)}</dd></div>
            </dl>
            <div className="border-t border-line p-4">
              <p className="text-xs leading-5 text-muted">{context.access.message}</p>
              <ButtonLink href="/lisensi" variant="secondary" size="sm" className="mt-2">Beli atau perpanjang lisensi</ButtonLink>
            </div>
          </Card>

          <Card>
            <CardHeader title="Akun" />
            <div className="space-y-2 p-4 text-sm">
              <div className="flex justify-between gap-2"><span className="text-muted">Nama</span><span className="text-right font-medium text-ink">{context.profile?.display_name || "—"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted">Email</span><span className="break-all text-right font-medium text-ink">{context.user.email}</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted">Peran</span><span className="font-medium text-ink">{context.membership.role === "tenant_admin" ? "Admin toko" : "Kasir"}</span></div>
              <div className="pt-2">
                <ButtonLink href="/auth/set-password" variant="secondary" size="sm">
                  <KeyRound className="h-3.5 w-3.5" /> Ubah kata sandi
                </ButtonLink>
              </div>
              <p className="text-2xs leading-5 text-muted">Pengelola platform tidak dapat melihat kata sandi. Untuk mengganti email, hubungi dukungan.</p>
            </div>
          </Card>

          <div className="rounded border border-line bg-white p-4 text-xs leading-5 text-muted">
            <p className="font-medium text-ink">Dokumen hukum</p>
            <p className="mt-1">
              Ketentuan, privasi, dan kebijakan berlaku sejak 13 Desember 2026.
            </p>
            <Link href="/privacy" className="mt-2 inline-block font-medium text-accent hover:underline">Baca kebijakan privasi</Link>
          </div>
        </aside>
      </div>
    </>
  );
}
