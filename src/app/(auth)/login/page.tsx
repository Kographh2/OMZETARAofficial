import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { isSupabaseConfigured } from "@/lib/config";
import { getSessionUser } from "@/lib/auth";
import { signInAction } from "@/app/auth-actions";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="card-base p-6">
        <h1 className="text-xl font-semibold text-ink">Masuk ke OMZETARA</h1>
        <Alert tone="warning" className="mt-4" title="Supabase belum dikonfigurasi">
          Aplikasi belum memiliki kredensial project. Salin <code>.env.example</code> ke{" "}
          <code>.env.local</code>, lalu isi NEXT_PUBLIC_SUPABASE_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY dari project Supabase
          yang sudah ada. Jangan membuat project baru tanpa persetujuan pemilik.
        </Alert>
        <p className="mt-4 text-sm leading-6 text-muted">
          Halaman publik tetap dapat ditampilkan dalam mode terbatas. Untuk menjalankan
          database dan autentikasi, konfigurasi server diperlukan.
        </p>
      </div>
    );
  }

  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <div className="card-base p-6 sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Masuk ke OMZETARA</h1>
      <p className="mt-1 text-sm text-muted">
        Gunakan akun admin toko atau kasir yang sudah terdaftar.
      </p>

      <form action={signInAction} className="mt-6 space-y-4">
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="input-base"
            placeholder="nama@toko.id"
          />
        </Field>
        <Field label="Kata sandi" htmlFor="password">
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="input-base"
            placeholder="••••••••"
          />
        </Field>
        <SubmitButton className="w-full" pendingLabel="Memeriksa…">
          Masuk
        </SubmitButton>
      </form>

      <div className="mt-5 border-t border-line pt-4 text-sm text-muted">
        Belum punya akun?{" "}
        <Link href="/daftar" className="font-medium text-accent hover:underline">
          Daftar dan coba gratis
        </Link>
      </div>
      <p className="mt-4 text-xs leading-5 text-muted">
        Super admin wajib mengaktifkan autentikasi dua faktor (TOTP) sebelum membuka konsol
        platform. Jangan gunakan akun super admin untuk operasional toko sehari-hari.
      </p>
    </div>
  );
}
