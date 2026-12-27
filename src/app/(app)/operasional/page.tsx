import { randomUUID } from "node:crypto";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { requireTenantAdmin } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { normalizeReportRange } from "@/lib/reports";
import { netProfit, type OperationsReport } from "@/lib/operations";
import { saveOperation } from "./actions";

export const metadata = { title: "Operasional" };
const currency = new Intl.NumberFormat("id-ID", { style:"currency", currency:"IDR", maximumFractionDigits:0 });
const rp = (value: string | bigint | number) => currency.format(BigInt(value));
const panel = "space-y-3 rounded-lg border border-line bg-white p-4";
const row = "flex items-center justify-between gap-3 border-b border-line py-2";
const button = "rounded-md bg-ink px-3 py-2 text-xs font-medium text-white disabled:opacity-50";
const grid = "grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4";
const input = "input-base mt-1 block w-full";
const messages = new Map([
  ["saved","Perubahan tersimpan."], ["invalid","Periksa nama, tanggal, takaran, dan nominal."],
  ["duplicate","Nama bahan sudah dipakai atau pengeluaran sudah dicatat."],
  ["failed","Gagal menyimpan. Muat ulang dan periksa data sebelum mencoba lagi."],
]);

function Quantity({ label, value }: { label:string; value?:number }) {
  return <label>{label}<input className={input} type="number" name="qty" min="0.001" max="999999999.999" step="0.001" defaultValue={value} required /></label>;
}
function Amount({ value }: { value?:number }) {
  return <label>{value ? "Harga kemasan" : "Jumlah"} (Rp)
    <input className={input} name="amount" type="number" min="1" max="999999999999" defaultValue={value} required />
  </label>;
}

export default async function OperationsPage({ searchParams }: {
  searchParams: Promise<{ from?:string; to?:string; result?:string }>;
}) {
  const { tenant, access } = await requireTenantAdmin();
  const params = await searchParams;
  const { from, to, error: rangeError } = normalizeReportRange(params.from, params.to);
  const db = await createServerSupabase();
  const { data, error } = await db.rpc("operations_report", { t:tenant.id, first_day:from, last_day:to });
  const header = <PageHeader title="Operasional" description="Bahan baku, resep, dan laba seluruh cabang toko." />;
  if (error || !data) return <>{header}<Alert tone="danger">Data operasional gagal dimuat. <a className="underline" href="/operasional">Coba lagi</a></Alert></>;
  const report = data as OperationsReport;
  const { ingredients, products, recipes, expenses } = report;
  const byId = new Map(ingredients.map(i => [i.id,i]));
  const today = new Intl.DateTimeFormat("en-CA",{ timeZone:"Asia/Jakarta" }).format(new Date());
  const message = messages.get(params.result ?? "");
  const fields = (op:string, id = randomUUID() as string) => <>
    <input type="hidden" name="op" value={op} />
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="from" value={from} />
    <input type="hidden" name="to" value={to} />
  </>;
  function ingredientForm(i?: OperationsReport["ingredients"][number]) {
    return <form action={saveOperation} className={grid}>
      {fields("ingredient", i?.id)}
      <label>Nama bahan<input className={input} name="name" defaultValue={i?.name} placeholder="Kopi bubuk" maxLength={120} required /></label>
      <div className="flex items-end gap-2">
        <Quantity label="Isi kemasan" value={i?.pack_qty} />
        {i ? <><input type="hidden" name="unit" value={i.unit} /><span className="pb-2">{i.unit}</span></> :
          <label>Satuan<select className={input} name="unit"><option>g</option><option>ml</option><option>pcs</option></select></label>}
      </div>
      <Amount value={i?.pack_idr} />
      {!i && <label>Stok awal (sesuai satuan)<input className={input} type="number" name="stock" defaultValue="0" min="0" step="0.001" max="999999999.999" required /></label>}
      <button className={button}>{i ? "Simpan bahan" : "Tambah bahan"}</button>
    </form>;
  }
  return <>
    {header}
    <div className="space-y-4 text-sm">
      {message && <Alert tone={params.result === "saved" ? "success" : "danger"}>{message}</Alert>}
      {rangeError && <Alert tone="warning">{rangeError} Menampilkan 30 hari terakhir.</Alert>}
      <section className={panel}>
        <h2 className="font-semibold">Laporan laba bersih</h2>
        <form className="flex flex-wrap items-end gap-3">
          <label>Dari (WIB)<input className={input} type="date" name="from" defaultValue={from} required /></label>
          <label>Sampai (WIB)<input className={input} type="date" name="to" defaultValue={to} required /></label>
          <button className={button}>Tampilkan</button>
        </form>
        {!report.count && <p>Belum ada pesanan lunas dalam periode ini.</p>}
        <dl className="tabular-nums">
          {Object.entries({
            [report.count + " pesanan lunas"]:report.sales,
            "Pajak":report.tax, "Biaya platform":report.fee, "HPP produk":report.cost, "Pengeluaran":report.spent,
          }).map(([name,value]) => <div className={row} key={name}><dt>{name}</dt><dd>{rp(value)}</dd></div>)}
          <div className="flex justify-between gap-3 pt-3 text-base font-semibold">
            <dt>{report.missing || report.estimated ? "Estimasi laba bersih" : "Laba bersih"}</dt><dd>{rp(netProfit(report))}</dd>
          </div>
        </dl>
        {report.missing > 0 && <Alert tone="warning">HPP untuk {report.missing} baris penjualan belum tersedia. Laba bisa terlalu tinggi. Lengkapi resep produk.</Alert>}
        {report.estimated > 0 && <Alert tone="info">{report.estimated} baris penjualan memakai biaya saat ini karena HPP saat pelunasan belum tercatat.</Alert>}
        <p className="text-xs text-muted">Total lunas setelah diskon dikurangi pajak, biaya platform, HPP produk, dan pengeluaran tercatat. Pesanan batal, pengembalian dana, dan pembayaran simulasi dikecualikan.</p>
      </section>
      {!access.canWrite && <Alert tone="warning">{access.message}</Alert>}
      <fieldset disabled={!access.canWrite} className="min-w-0 space-y-4">
        <section className={panel}>
          <h2 className="font-semibold">Pengeluaran</h2>
          <p className="text-xs text-muted">Catat biaya seperti sewa dan gaji. Hindari mencatat ulang bahan yang sudah masuk HPP.</p>
          <form action={saveOperation} className={grid}>
            {fields("expense")}
            <label>Tanggal<input className={input} name="date" type="date" defaultValue={today >= from && today <= to ? today : to} required /></label>
            <label>Keterangan<input className={input} name="name" maxLength={120} required /></label>
            <Amount /><button className={button}>Catat pengeluaran</button>
          </form>
          {!expenses.length && <p>Belum ada pengeluaran pada periode ini.</p>}
          {expenses.map(e => <div key={e.id} className={row}><span>{e.date.split("-").reverse().join("/")} · {e.name}</span><span>{rp(e.amount)}</span></div>)}
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Bahan baku</h2>
          <p className="text-xs text-muted">Stok saat ini dihitung dari stok awal dan isi ulang dikurangi pemakaian sejak resep aktif. Pesanan batal atau dikembalikan memulihkan stok. Perubahan harga tidak menambah stok.</p>
          {ingredientForm()}
          {!ingredients.length && <p>Tambahkan bahan pertama untuk menyusun resep.</p>}
          {ingredients.map(i => <div key={i.id} className="border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong>{i.name}</strong> · {rp(i.pack_idr)} / {i.pack_qty} {i.unit}
                <p className={i.stock <= 0 ? "text-red-700" : "text-muted"}>
                  Stok {i.stock.toLocaleString("id-ID",{ maximumFractionDigits:6 })} {i.unit} · Terpakai periode ini {i.used.toLocaleString("id-ID",{ maximumFractionDigits:6 })} {i.unit}
                </p>
              </div>
              <form action={saveOperation} className="flex items-end gap-2">
                {fields("restock")}
                <input type="hidden" name="ingredient" value={i.id} />
                <Quantity label={`Tambah stok (${i.unit})`} />
                <button className={button} aria-label={`Isi ulang ${i.name}`}>Isi ulang</button>
              </form>
            </div>
            <details>
              <summary className="cursor-pointer py-2 text-xs underline">Ubah nama atau harga kemasan</summary>
              {ingredientForm(i)}
            </details>
          </div>)}
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Resep per produk</h2>
          <p className="text-xs text-muted">Pilih bahan dan isi takaran untuk satu porsi. Menyimpan bahan yang sama mengganti takaran sebelumnya. Jika biaya resep tidak tersedia, laporan memakai biaya produk dari katalog. HPP dibulatkan per baris penjualan.</p>
          {!products.length && <p>Tambahkan produk di katalog terlebih dahulu.</p>}
          {products.length > 0 && ingredients.length > 0 && <form action={saveOperation} className={grid}>
            <input type="hidden" name="op" value="recipe" />
            <input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} />
            <label>Produk<select className={input} name="id" required>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label>Bahan<select className={input} name="ingredient" required>{ingredients.map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select></label>
            <Quantity label="Takaran" /><button className={button}>Simpan takaran</button>
          </form>}
          {products.map(p => <div key={p.id}>
            <div className={row}><strong>{p.name}</strong><span>{p.cost === null ? "Belum ada resep" : "HPP " + rp(p.cost)}</span></div>
            {recipes.filter(r => r.product_id === p.id).map(r => {
              const i = byId.get(r.ingredient_id);
              return <form key={r.ingredient_id} action={saveOperation} className="flex justify-between gap-3 py-2 text-xs">
                {fields("remove",p.id)}<input type="hidden" name="ingredient" value={r.ingredient_id} />
                <span>{i?.name} · {r.qty} {i?.unit}</span>
                <button className="underline" aria-label={`Hapus ${i?.name} dari ${p.name}`}>Hapus dari resep</button>
              </form>;
            })}
          </div>)}
        </section>
      </fieldset>
    </div>
  </>;
}
