import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LogOut, ShieldCheck } from "lucide-react";
import { BrandWordmark } from "@/components/brand";
import { requireSuperAdmin } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import { signOutAction } from "@/app/auth-actions";
import { TotpChallengeForm, TotpSetupForm } from "@/app/super-admin/security/security-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Keamanan platform",
  robots: { index: false, follow: false },
};

export default async function SuperAdminSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string }>;
}) {
  const params = await searchParams;
  const session = await requireSuperAdmin({ requireMfa: false });
  const supabase = await createServerSupabase();
  const [{ data: factorData }, { data: aal }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const verified =
    factorData?.all?.filter(
      (factor) => factor.factor_type === "totp" && factor.status === "verified",
    ) ?? [];
  const atAal2 = aal?.currentLevel === "aal2";

  if (verified.length > 0 && atAal2) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <BrandWordmark compact className="mb-6" />
        <div className="rounded-xl border border-line bg-white p-6 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-positive" />
          <h1 className="mt-3 text-lg font-semibold text-ink">MFA sudah terverifikasi</h1>
          <p className="mt-1 text-xs leading-5 text-muted">Sesi ini memiliki akses platform penuh.</p>
          <Link href="/super-admin" className="mt-4 inline-flex items-center gap-1 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90">
            <ArrowLeft className="h-4 w-4" /> Buka konsol
          </Link>
        </div>
      </div>
    );
  }

  if (verified.length > 0 && !atAal2) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <BrandWordmark compact className="mb-6" />
        <div className="rounded-xl border border-line bg-white p-6">
          <p className="text-2xs uppercase tracking-[0.16em] text-muted">Verifikasi langkah kedua</p>
          <h1 className="mt-1 text-lg font-semibold text-ink">Masukkan kode autentikator</h1>
          <p className="mt-1 text-xs leading-5 text-muted">Akun {session.user.email} memerlukan kode TOTP untuk membuka konsol platform.</p>
          <div className="mt-4">
            <TotpChallengeForm factorId={verified[0].id} />
          </div>
        </div>
        <form action={signOutAction} className="mt-4 text-center">
          <button type="submit" className="inline-flex items-center gap-1 text-2xs text-muted hover:text-ink"><LogOut className="h-3 w-3" /> Keluar</button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <BrandWordmark compact className="mb-6" />
      <div className="rounded-xl border border-line bg-white p-6">
        <p className="text-2xs uppercase tracking-[0.16em] text-muted">Keamanan Admin OMZETARA</p>
        <h1 className="mt-1 text-lg font-semibold text-ink">Aktifkan autentikator</h1>
        <p className="mt-1 text-xs leading-5 text-muted">
          MFA wajib sebelum mengakses data tenant. Setup hanya perlu sekali; setelah itu setiap login meminta kode.
        </p>
        {params.setup === "1" ? (
          <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-2xs leading-5 text-amber-900">
            Konsol terkunci sampai autentikator aktif dan kode diverifikasi.
          </div>
        ) : null}
        <div className="mt-4">
          <TotpSetupForm />
        </div>
      </div>
      <form action={signOutAction} className="mt-4 text-center">
        <button type="submit" className="inline-flex items-center gap-1 text-2xs text-muted hover:text-ink"><LogOut className="h-3 w-3" /> Keluar</button>
      </form>
    </div>
  );
}
