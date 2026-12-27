import { QueueSettings } from "@/components/queue-settings";
import { PageHeader } from "@/components/ui/layout";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata = { title: "Antrean & layar pelanggan" };
export default async function QueuePage() {
  const ctx = await requireTenantAdmin();
  const { data, error } = await createAdminClient()
    .from("queue_demo")
    .select("*")
    .eq("tenant_id", ctx.tenant.id)
    .maybeSingle();
  return (
    <>
      <PageHeader
        title="Antrean & layar pelanggan"
        description="Atur antrean dan promosi yang muncul di layar pelanggan untuk semua cabang."
      />
      {error ? (
        <p role="alert" className="rounded-xl border bg-white p-5">
          Pengaturan antrean belum bisa dimuat. Muat ulang halaman untuk mencoba
          lagi.
        </p>
      ) : (
        <QueueSettings
          key={ctx.tenant.id}
          initialEnabled={!!data?.enabled}
          initialPromo={data?.promo ?? ""}
          initialList={data?.playlist??[]}
          store={ctx.tenant.name}
          slug={ctx.tenant.slug}
          canWrite={ctx.access.canWrite}
        />
      )}
    </>
  );
}
