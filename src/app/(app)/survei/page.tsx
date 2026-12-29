import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import Link from "next/link";
export const metadata = { title: "Survei pelanggan" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const ctx = await requireTenantAdmin();
  const page = Math.max(1, parseInt((await searchParams).page || "1") || 1);
  const { data, error } = await createAdminClient()
    .from("receipt_feedback")
    .select(
      "rating,message,answered_at,orders!inner(order_number,tenant_id,branches(name))",
    )
    .eq("tenant_id", ctx.tenant.id)
    .eq("orders.tenant_id", ctx.tenant.id)
    .not("answered_at", "is", null)
    .order("answered_at", { ascending: false })
    .range((page - 1) * 20, page * 20);
  return (
    <main className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Survei pelanggan</h1>
      <p className="text-sm text-muted">
        Penilaian dari struk yang sudah lunas, terbaru di atas.
      </p>
      {error ? (
        <p role="alert">
          Tanggapan tidak dapat dimuat. Periksa koneksi dan migrasi.
        </p>
      ) : !data.length ? (
        <p>Belum ada tanggapan.</p>
      ) : (
        data.slice(0, 20).map((r) => {
          const o = Array.isArray(r.orders) ? r.orders[0] : r.orders;
          const b = Array.isArray(o?.branches) ? o.branches[0] : o?.branches;
          return (
            <article key={o.order_number} className="card-base space-y-2 p-4">
              <strong className="text-accent">{r.rating} / 5</strong>
              <p className="break-words">{r.message || "Tanpa komentar"}</p>
              <small className="text-muted">
                {b?.name || "Online"} · {o.order_number} ·{" "}
                {formatDateTime(r.answered_at)}
              </small>
            </article>
          );
        })
      )}
      <nav className="flex justify-between">
        {page > 1 && (
          <Link href={"/survei?page=" + (page - 1)}>Sebelumnya</Link>
        )}
        {data && data.length > 20 && (
          <Link href={"/survei?page=" + (page + 1)}>Berikutnya</Link>
        )}
      </nav>
    </main>
  );
}
