import { randomUUID } from "node:crypto";
import { z } from "zod";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatIDR, formatDateTime } from "@/lib/utils";
import { SubmitButton } from "@/components/ui/submit-button";
const path = "/super-admin/platform";
async function submit(form: FormData) {
  "use server";
  const s = await requireSuperAdmin();
  const parsed = z
    .object({
      op: z.enum(["promo", "reserve", "clear", "sent", "cancelled"]),
      i: z.string().uuid(),
      n: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      ref: z.string().trim().min(4).max(120),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect(path + "?result=error");
  const { error } = await createAdminClient().rpc("platform_cashflow", {
    a: s.user.id,
    ...parsed.data,
  });
  redirect(path + "?result=" + (error ? "error" : "saved"));
}
function Action({
  op,
  i = randomUUID(),
  amount,
  label,
  placeholder,
}: {
  op: string;
  i?: string;
  amount?: number;
  label: string;
  placeholder?: string;
}) {
  return (
    <form action={submit} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="i" value={i} />
      <input
        className="input-base max-w-44"
        aria-label={op === "promo" ? "Bulan promo" : "Nominal rupiah"}
        type={amount === undefined || op === "promo" ? "number" : "hidden"}
        required
        min={op === "promo" ? 0 : 1}
        max={op === "promo" ? 12 : undefined}
        name="n"
        placeholder="Nominal bersih"
        defaultValue={amount}
      />
      <input
        className="input-base max-w-64"
        name="ref"
        required
        minLength={4}
        maxLength={120}
        placeholder={placeholder}
        aria-label={placeholder}
        type={placeholder ? "text" : "hidden"}
        defaultValue={placeholder ? undefined : "none"}
      />
      <SubmitButton pendingLabel="Menyimpan…">{label}</SubmitButton>
    </form>
  );
}
export default async function Platform({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; page?: string }>;
}) {
  const s = await requireSuperAdmin(),
    db = createAdminClient(),
    q = await searchParams;
  const start = (Math.max(1, Number.parseInt(q.page || "1") || 1) - 1) * 25;
  const [bal, settings, entries, cash] = await Promise.all([
    db.rpc("platform_balance", { a: s.user.id }),
    db.from("platform_settings").select("growth_months").eq("id", 1).single(),
    db
      .from("platform_finance_entries")
      .select(
        "id,category,description,amount_idr,created_at,platform_cleared(net,proof)",
      )
      .eq("entry_type", "income")
      .in("category", ["license", "order_fee"])
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, start + 24),
    db
      .from("platform_cashouts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (!bal.data || !settings.data || !entries.data || !cash.data)
    return (
      <p role="alert">Laporan tidak tersedia. Periksa koneksi dan migrasi.</p>
    );
  const v = bal.data;
  return (
    <main className="space-y-5">
      <h1 className="text-2xl font-semibold">Dana platform</h1>
      {q.result && (
        <p role="status">
          {q.result === "saved"
            ? "Perubahan tersimpan."
            : "Gagal menyimpan. Periksa saldo, nominal dan referensi."}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {Object.entries({
          "Lisensi bruto": v.licenses,
          "Biaya platform": v.fees,
          Terekonsiliasi: v.cleared,
          Dicadangkan: v.reserved,
          "Sudah ditransfer": v.sent,
          Tersedia: v.cleared - v.sent - v.reserved,
        }).map(([k, n]) => (
          <div className="card-base p-4" key={k}>
            <p className="text-sm text-muted">{k}</p>
            <strong className="text-xl">{formatIDR(Number(n))}</strong>
          </div>
        ))}
      </div>
      <section className="card-base space-y-3 p-5">
        <h2 className="font-semibold">Promo Growth untuk pemilik baru</h2>
        <p>Durasi gratis dalam bulan. Isi 0 untuk menonaktifkan.</p>
        <Action
          op="promo"
          amount={settings.data.growth_months}
          label="Simpan promo"
        />
      </section>
      <section className="card-base space-y-4 p-5">
        <h2 className="font-semibold">Penarikan platform</h2>
        <p className="text-sm">
          Pencatatan manual. Reservasi tidak mengirim uang. Setelah transfer di
          bank, masukkan referensi bank unik.
        </p>
        <Action
          op="reserve"
          label="Cadangkan saldo"
          placeholder="Alias rekening tujuan"
        />
        {cash.data.map((w) => (
          <div key={w.id} className="space-y-2 border-t pt-3">
            <strong>
              {formatIDR(w.amount)} · {w.destination}
            </strong>
            <p>
              {formatDateTime(w.created_at)} ·{" "}
              {w.state === "reserved"
                ? "Dicadangkan"
                : w.state === "sent"
                  ? "Ditransfer · " + w.proof
                  : "Dibatalkan"}
            </p>
            {w.state === "reserved" && (
              <>
                <Action
                  i={w.id}
                  amount={0}
                  op="sent"
                  label="Konfirmasi transfer"
                  placeholder="Referensi bank"
                />
                <Action
                  i={w.id}
                  amount={0}
                  op="cancelled"
                  label="Batalkan reservasi"
                />
              </>
            )}
          </div>
        ))}
      </section>
      <section className="card-base space-y-4 p-5">
        <h2 className="font-semibold">Laporan penerimaan</h2>
        <p className="text-sm">
          Hanya catat dana bersih yang benar-benar diterima platform. Gunakan
          referensi unik per baris mutasi. Jangan masukkan omzet toko.
        </p>
        {entries.data.length === 0 && <p>Belum ada penerimaan.</p>}
        {entries.data.map((r) => {
          const cleared = Array.isArray(r.platform_cleared)
            ? r.platform_cleared[0]
            : r.platform_cleared;
          return (
            <div key={r.id} className="space-y-2 border-t pt-3">
              <strong>
                {r.category === "license" ? "Lisensi" : "Biaya platform"} ·{" "}
                {formatIDR(r.amount_idr)}
              </strong>
              <p className="break-words text-sm">
                {formatDateTime(r.created_at)} · {r.description}
              </p>
              {cleared ? (
                <p>
                  Bersih {formatIDR(cleared.net)} · {cleared.proof}
                </p>
              ) : (
                <Action
                  op="clear"
                  i={r.id}
                  placeholder="Referensi settlement"
                  label="Catat penerimaan"
                />
              )}
            </div>
          );
        })}
        {start > 0 && <a href={path + "?page=" + start / 25}>← Sebelumnya </a>}
        {entries.data.length === 25 && (
          <a href={path + "?page=" + (start / 25 + 2)}>Selanjutnya →</a>
        )}
      </section>
    </main>
  );
}
