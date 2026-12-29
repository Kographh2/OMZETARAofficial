import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Save, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getBinderPayConfigStatus } from "@/lib/payments";
import { updatePlatformSettingsAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Pengaturan platform" };

export default async function PlatformSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const session = await requireSuperAdmin();
  const params = await searchParams;
  const admin = createAdminClient();
  const { data: settings } = await admin.from("platform_settings").select("*").eq("id", 1).maybeSingle();
  const binderPayStatus = getBinderPayConfigStatus();
  const binderpayEnvironment = process.env.BINDERPAY_ENV === "sandbox" ? "sandbox" : "production";

  return (
    <>
      <PageHeader title="Pengaturan platform" description="Uji coba, masa tenggang, bonus, pemeliharaan, dan kanal dukungan." />
      {params.notif ? <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">{params.notif}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Kebijakan global" description="Perubahan berlaku untuk tenant baru dan perhitungan akses berikutnya." />
          <form action={updatePlatformSettingsAction} className="space-y-4 p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Uji coba Growth (atur di Dana & promo platform)" htmlFor="trialDays">
                <input readOnly id="trialDays" name="trialDays" type="number" min={0} max={365} required defaultValue={settings?.trial_days ?? 90} className="input-base" />
              </Field>
              <Field label="Masa tenggang (hari)" htmlFor="graceDays">
                <input id="graceDays" name="graceDays" type="number" min={0} max={365} required defaultValue={settings?.grace_days ?? 7} className="input-base" />
              </Field>
              <Field label="Bonus promosi (hari)" htmlFor="bonusDays">
                <input id="bonusDays" name="bonusDays" type="number" min={0} max={365} required defaultValue={settings?.bonus_days ?? 60} className="input-base" />
              </Field>
            </div>
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" name="bonusEnabled" defaultChecked={settings?.bonus_enabled ?? true} className="mt-0.5 h-4 w-4" />
              <span>Aktifkan bonus pada aktivasi lisensi. Admin tetap dapat menonaktifkan per aktivasi.</span>
            </label>
            <div className="rounded border border-line bg-paper px-3 py-2 text-2xs leading-5 text-muted">
              Uji coba baru hanya untuk tenant yang memenuhi syarat. Menurunkan angka tidak mengubah lisensi yang sudah berjalan.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp penjualan" htmlFor="salesWhatsapp" help="Format internasional, contoh 62812...">
                <input id="salesWhatsapp" name="salesWhatsapp" maxLength={30} defaultValue={settings?.sales_whatsapp ?? ""} className="input-base" placeholder="62812..." />
              </Field>
              <Field label="Email dukungan" htmlFor="supportEmail">
                <input id="supportEmail" name="supportEmail" type="email" maxLength={120} defaultValue={settings?.support_email ?? ""} className="input-base" placeholder="dukungan@domain.id" />
              </Field>
            </div>
            <Link href="/super-admin/maintenance" className="block rounded-lg border border-line p-4 text-sm hover:border-accent">
              <strong className="text-accent">Kelola pemeliharaan →</strong>
              <span className="mt-1 block text-muted">Web {settings?.maintenance_mode ? "aktif" : "nonaktif"} · Aplikasi {settings?.maintenance_app ? "aktif" : "nonaktif"}</span>
            </Link>
            <div className="flex justify-end border-t border-line pt-4">
              <SubmitButton pendingLabel="Menyimpan…"><Save className="h-4 w-4" /> Simpan pengaturan</SubmitButton>
            </div>
          </form>
        </Card>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Keamanan akun" action={<ShieldCheck className="h-4 w-4 text-positive" />} />
            <div className="p-4 text-xs leading-5 text-muted">
              <p className="font-medium text-ink">MFA wajib aktif</p>
              <p className="mt-1">Sesi ini telah melewati TOTP. Jangan menonaktifkan MFA pada akun Admin OMZETARA.</p>
              <Link href="/super-admin/security" className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline"><KeyRound className="h-3.5 w-3.5" /> Kelola autentikator</Link>
              <p className="mt-3 break-all text-2xs">{session.user.email}</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Pembayaran QRIS" />
            <dl className="space-y-2 p-4 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-muted">Provider</dt><dd className="font-medium text-ink">BinderPay</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Status</dt><dd className="font-medium text-ink">{binderPayStatus.configured ? "Aktif" : binderPayStatus.reason === "invalid_keys" ? "Kunci tidak valid" : "Belum dikonfigurasi"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Lingkungan</dt><dd className="font-medium text-ink">{binderpayEnvironment}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Webhook</dt><dd className="font-medium text-ink">Signature RSA</dd></div>
            </dl>
            <p className="border-t border-line p-4 text-2xs leading-5 text-muted">
              Kredensial BinderPay hanya dibaca dari environment server. QRIS aktif setelah partner ID,
              private key, public key, dan URL callback produksi terverifikasi.
            </p>
          </Card>

          <div className="rounded border border-line bg-white p-4 text-2xs leading-5 text-muted">
            <p className="text-xs font-medium text-ink">Kebijakan legal</p>
            <p className="mt-1">
              Ketentuan, privasi, dan kebijakan berlaku sejak 13 Desember 2026.
            </p>
            <Link href="/privacy" className="mt-2 inline-block font-medium text-accent hover:underline">Lihat kebijakan</Link>
          </div>
        </aside>
      </div>
    </>
  );
}
