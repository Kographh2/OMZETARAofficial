import { PointTools } from "@/components/point-tools";
import { savePoints, staffPoints } from "@/lib/point-actions";
import { requireTenantContext } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
export default async function Points() {
  const ctx = await requireTenantContext(),
    db = createAdminClient();
  const [program, rewards] = await Promise.all([
    db
      .from("point_programs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle(),
    db
      .from("point_rewards")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .eq("active", true)
      .order("cost"),
  ]);
  const btn = "rounded-lg bg-emerald-800 px-4 py-2 text-white",
    field = "w-full rounded-lg border p-2 mt-1";
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5 text-sm">
      <h1 className="text-xl font-semibold">Poin pelanggan</h1>
      {program.error || rewards.error ? (
        <p role="alert">Program belum tersedia. Periksa migrasi poin.</p>
      ) : (
        <>
          {program.data?.enabled ? (
            <PointTools call={staffPoints} />
          ) : (
            <p>Program belum aktif. Saldo lama tetap tersimpan.</p>
          )}
          {ctx.isAdmin && (
            <form
              action={savePoints}
              className="grid gap-4 rounded-xl border bg-white p-5"
            >
              <label>
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={program.data?.enabled}
                />{" "}
                Aktifkan poin di semua cabang toko ini
              </label>
              <label>
                Rupiah untuk 1 poin
                <input
                  className={field}
                  type="number"
                  name="rate"
                  defaultValue={program.data?.rupiah_per_point ?? 10000}
                  required
                  min={1}
                  max={100000000}
                />
              </label>
              <p>
                Setiap transaksi dibulatkan ke bawah setelah lunas. Perubahan
                berlaku untuk pesanan baru. Refund membatalkan poin.
              </p>
              <button className={btn} name="op" value="config">
                Simpan pengaturan
              </button>
            </form>
          )}
          <h2 className="font-semibold">Hadiah toko</h2>
          {!rewards.data?.length && <p>Belum ada hadiah.</p>}
          {rewards.data?.map((r) => (
            <form
              action={savePoints}
              key={r.id}
              className="flex justify-between border-b pb-3"
            >
              {r.title} · {r.cost} poin
              <input type="hidden" name="id" value={r.id} />
              {ctx.isAdmin && (
                <button className="text-red-700" name="op" value="remove">
                  Nonaktifkan
                </button>
              )}
            </form>
          ))}
          {ctx.isAdmin && (
            <form action={savePoints} className="grid gap-3">
              <label>
                Nama hadiah
                <input
                  className={field}
                  name="title"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Contoh · Es teh gratis"
                />
              </label>
              <label>
                Jumlah poin
                <input
                  className={field}
                  name="cost"
                  type="number"
                  min={1}
                  max={10000000}
                  required
                />
              </label>
              <button className={btn} name="op" value="add">
                Tambah hadiah
              </button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
