import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui/layout";
import Technical from "./technical";
import { Issuer } from "./issuer";
import { AppQrisSettings } from "@/components/app-qris-settings";

export const metadata = { title: "Akses aplikasi" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ technical?: string }>;
}) {
  await requireSuperAdmin();
  if ((await searchParams).technical)
    return (
      <>
        <Link href="/super-admin/api">← Akses aplikasi</Link>
        <Technical />
      </>
    );
  const { data, error } = await createAdminClient()
    .from("pos_activation_targets")
    .select("*")
    .order("tenant_name");
  return (
    <>
      <PageHeader
        title="Akses aplikasi"
        description="Satu kredensial untuk satu instalasi kasir."
        actions={
          <Link className="text-sm underline" href="?technical=1">
            Kelola API teknis
          </Link>
        }
      />
      <Card className="max-w-2xl p-5 text-sm">
        {error ? (
          "Data cabang gagal dimuat. Periksa migrasi database."
        ) : !data.length ? (
          "Belum ada cabang aktif dengan admin dan lisensi yang berlaku."
        ) : (
          <Issuer
            targets={data.map((t) => ({
              value: [t.tenant_id, t.branch_id, t.admin_id].join("/"),
              label: [
                t.tenant_name,
                t.branch_name,
                t.admin_name,
                t.admin_id.slice(0, 8),
              ].join(" · "),
            }))}
          />
        )}
      </Card>
      <div className="max-w-2xl"><AppQrisSettings platform /></div>
    </>
  );
}
