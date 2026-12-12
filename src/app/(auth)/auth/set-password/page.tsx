import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/feedback";
import { getSessionUser } from "@/lib/auth";
import { SetPasswordForm } from "./set-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Atur kata sandi" };

export default async function SetPasswordPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?notif=Masuk+melalui+tautan+undangan+terlebih+dahulu.&kind=info");
  }

  return (
    <div className="card-base p-6 sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Atur kata sandi</h1>
      <p className="mt-1 text-sm leading-6 text-muted">
        Buat kata sandi untuk akun <span className="font-medium text-ink">{user.email}</span>.
        Kata sandi tidak dikirim melalui email atau WhatsApp.
      </p>
      <div className="mt-4">
        <Alert tone="info">
          Gunakan kata sandi unik yang tidak dipakai di layanan lain. Jangan bagikan kata
          sandi kepada admin toko atau pengelola platform.
        </Alert>
      </div>
      <div className="mt-5">
        <SetPasswordForm />
      </div>
    </div>
  );
}
