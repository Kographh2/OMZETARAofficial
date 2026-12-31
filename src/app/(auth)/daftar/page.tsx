import { GoogleLogin } from "@/components/google-login";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { isSupabaseConfigured } from "@/lib/config";
import { getSessionUser } from "@/lib/auth";
import { signUpAction } from "@/app/auth-actions";

export const metadata: Metadata = { title: "Daftar" };

export default async function RegisterPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="card-base p-6">
        <h1 className="text-xl font-semibold text-ink">Daftar akun</h1>
        <Alert tone="warning" className="mt-4" title="Supabase belum dikonfigurasi">
          Pendaftaran memerlukan project Supabase yang sudah ada. Isi environment lokal
          terlebih dahulu; jangan membuat project baru tanpa persetujuan pemilik.
        </Alert>
      </div>
    );
  }

  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <div className="card-base p-6 sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Buat akun toko</h1>
      <p className="mt-1 text-sm leading-6 text-muted">
        Akun pertama menjadi admin toko. Setelah akun dibuat, Anda akan mengisi nama toko
        dan tautan pesanan.
      </p>

      <GoogleLogin/>
      <form action={signUpAction} className="mt-6 space-y-4">
        <Field label="Nama Anda" htmlFor="displayName">
          <input
            id="displayName"
            name="displayName"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            className="input-base"
            placeholder="Nama pemilik atau pengelola"
          />
        </Field>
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kata sandi" htmlFor="password" help="Minimal 8 karakter.">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className="input-base"
            />
          </Field>
          <Field label="Ulangi kata sandi" htmlFor="confirmPassword">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className="input-base"
            />
          </Field>
        </div>
        <div className="rounded border border-line bg-paper px-3 py-2.5 text-xs leading-5 text-muted">
          Dengan mendaftar, Anda menyetujui Ketentuan Layanan dan Kebijakan Privasi.
          Uji coba hanya untuk pendaftaran baru yang memenuhi syarat; penyalahgunaan
          dapat dibatasi.
        </div>
        <SubmitButton className="w-full" pendingLabel="Membuat akun…">
          Buat akun
        </SubmitButton>
      </form>

      <div className="mt-5 border-t border-line pt-4 text-sm text-muted">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Masuk
        </Link>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">
        Dengan melanjutkan, Anda menyatakan berwenang mewakili usaha yang didaftarkan dan
        akan mematuhi kebijakan penggunaan.
      </p>
    </div>
  );
}
