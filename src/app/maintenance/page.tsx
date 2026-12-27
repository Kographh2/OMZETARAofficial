import { getPublicSupabaseConfig } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { readMaintenance } from "@/lib/maintenance";
import { StatusPage } from "@/components/maintenance";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Status layanan",
  robots: { index: false, follow: false },
};
export default async function MaintenancePage() {
  if (!getPublicSupabaseConfig())
    return <StatusPage initial={null} signedIn={false} />;
  const db = await createServerSupabase();
  const [state, session] = await Promise.all([
    readMaintenance(db),
    db.auth.getUser(),
  ]);
  return <StatusPage initial={state} signedIn={!!session.data.user} />;
}
