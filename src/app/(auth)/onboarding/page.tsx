import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/feedback";
import { getPlatformAdmin, getSessionUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Siapkan toko" };

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) redirect("/login");

  const user = await getSessionUser();
  if (!user) redirect("/login");

  const supabase = await createServerSupabase();
  const { data: membership } = await supabase
    .from("tenant_memberships")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (membership) redirect("/dashboard");
  const admin = await getPlatformAdmin(user.id);
  if (admin) redirect("/super-admin");

  return (
    <div className="card-base p-6 sm:p-7">
      <p className="eyebrow">Langkah terakhir</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink">Siapkan toko Anda</h1>
      <p className="mt-1 text-sm leading-6 text-muted">
        Isi identitas dasar. Menu, staf, dan pembayaran dapat dilengkapi setelah masuk ke
        dashboard.
      </p>
      <div className="mt-4">
        <Alert tone="info">
          Belum ada data toko yang dibuat. Proses ini membuat ruang data terpisah untuk
          usaha Anda dan lisensi uji coba.
        </Alert>
      </div>
      <OnboardingForm />
    </div>
  );
}
