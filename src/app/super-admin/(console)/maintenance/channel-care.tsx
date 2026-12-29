import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SubmitButton } from "@/components/ui/submit-button";
async function update(f: FormData) {
  "use server";
  const { user } = await requireSuperAdmin();
  const rev = z.string().uuid().parse(f.get("rev"));
  const { error } = await createAdminClient().rpc("set_channel_maintenance", {
    actor: user.id,
    rev,
    q: f.has("qris"),
    v: f.has("va"),
    r: f.has("retail"),
  });
  redirect("/super-admin/maintenance?care=" + (error ? "failed" : "ok"));
}
export async function ChannelCare({ result }: { result?: string }) {
  const { data } = await createAdminClient()
    .from("channel_maintenance")
    .select("*")
    .single();
  if (!data)
    return (
      <p role="alert">
        Pengaturan pembayaran belum tersedia. Periksa migrasi 0037.
      </p>
    );
  return (
    <form
      key={data.revision}
      action={update}
      className="card-base space-y-4 p-5"
    >
      <input type="hidden" name="rev" value={data.revision} />
      <h2 className="font-semibold">Pemeliharaan pembayaran</h2>
      <p className="text-sm text-muted">
        Centang untuk menjeda tagihan baru. Tagihan yang sudah diterbitkan tetap
        menerima konfirmasi pembayaran.
      </p>
      <div className="grid gap-3 md:grid-cols-3">
        {Object.entries({
          qris: "QRIS",
          va: "Virtual Account",
          retail: "Gerai ritel · Lisensi",
        }).map(([key, name]) => (
          <label
            key={key}
            className="flex items-center gap-3 rounded-lg border p-3 has-[:checked]:border-amber-500"
          >
            <input type="checkbox" name={key} defaultChecked={data[key]} />
            <span>
              {name}
              <small className="block text-muted">
                {data[key] ? "Sedang dalam perbaikan" : "Beroperasi"}
              </small>
            </span>
          </label>
        ))}
      </div>
      {result && (
        <p role="status">
          {result === "ok"
            ? "Status pembayaran tersimpan."
            : "Gagal menyimpan. Muat ulang dan coba lagi."}
        </p>
      )}
      <SubmitButton>Simpan status pembayaran</SubmitButton>
    </form>
  );
}
