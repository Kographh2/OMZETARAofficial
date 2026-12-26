import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { configureQueue } from "@/lib/queue-actions";
export async function QueueSettings() {
  const ctx = await requireTenantAdmin();
  const { data, error } = await createAdminClient()
    .from("queue_demo")
    .select("enabled,promo")
    .eq("tenant_id", ctx.tenant.id)
    .maybeSingle();
  if (error) return <p role="status">Layanan antrean beta belum tersedia.</p>;
  return (
    <form
      key={JSON.stringify(data)}
      action={configureQueue}
      className="my-5 grid gap-3 rounded-lg border border-line bg-white p-5 text-sm"
    >
      <h2 className="font-semibold text-lg">
        Antrean & layar pelanggan · Beta
      </h2>
      <p>
        Mode demo berlaku untuk pesanan baru di semua cabang. Transaksi tetap
        nyata. Nomor online dibagikan per toko, sedangkan pesanan langsung
        tampil di kasir pembuatnya. Layar menyertakan pesan singkat OMZETARA.
      </p>
      <label>
        <input type="checkbox" name="enabled" defaultChecked={data?.enabled} />{" "}
        Aktifkan mode demo antrean
      </label>
      <label>
        Promosi toko · Teks atau URL publik Supabase Storage (JPG, PNG, WebP, MP4 atau WebM)
        <input
          name="promo"
          className="mt-1 block w-full rounded border border-line p-2"
          defaultValue={data?.promo}
          placeholder="Contoh: Gratis es teh untuk setiap paket makan siang"
          maxLength={1024} title="Gunakan teks atau URL publik Supabase Storage"
        />
      </label>
      <p>
        Aktifkan juga pemesanan online agar QR menu tampil. Status tersimpan{" "}
        <strong>{data?.enabled ? "aktif" : "nonaktif"}</strong>.
      </p>
      <button className="justify-self-start rounded bg-ink px-4 py-2 text-white">
        Simpan pengaturan
      </button>
    </form>
  );
}
