import Link from "next/link";
import { requireTenantAdmin } from "@/lib/tenant";
import { formatIDR } from "@/lib/utils";
import { loadHppData } from "./data";
import { CalculationForm } from "./calculation-form";
import { MaterialForm } from "./material-form";

export const metadata = { title: "Kalkulator HPP" };

export default async function HppPage() {
  await requireTenantAdmin();
  const { materials, products, calculations } = await loadHppData(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Kalkulator HPP</h1>
          <p className="mt-1 text-sm text-muted">
            Hitung harga pokok produksi berdasarkan bahan baku, kemasan, dan biaya tambahan.
          </p>
        </div>
        <Link href="/settings" className="text-xs font-medium text-ink underline">
          Kembali ke pengaturan
        </Link>
      </div>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">Kalkulasi baru</h2>
        <p className="mt-1 text-2xs leading-5 text-muted">
          Simpan kalkulasi untuk melihat hasil dan membandingkan dengan harga jual. Harga jual
          produk tidak diubah otomatis.
        </p>
        <div className="mt-3">
          <CalculationForm initial={null} materials={materials} products={products} />
        </div>
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">Bahan baku & riwayat harga</h2>
        <p className="mt-1 text-2xs leading-5 text-muted">
          Setiap simpanan harga menambah satu baris riwayat. “Hitung ulang” pada kalkulasi memakai
          harga bahan baku terbaru.
        </p>
        <div className="mt-3">
          <MaterialForm />
        </div>
        {materials.length === 0 ? (
          <p className="mt-3 text-xs text-muted">Belum ada bahan baku. Tambahkan di atas.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {materials.map((material) => (
              <li key={material.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-ink">
                  {material.name} <span className="text-2xs text-muted">({material.unit})</span>
                </span>
                <span className="tabular-nums text-ink">
                  Rp{(material.latestPriceIdr ?? 0).toLocaleString("id-ID")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">Kalkulasi tersimpan</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-paper text-left text-2xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Nama</th>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">Hasil</th>
                <th className="px-3 py-2">HPP/unit</th>
                <th className="px-3 py-2">Harga target</th>
                <th className="px-3 py-2">Diperbarui</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {calculations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-xs text-muted">
                    Belum ada kalkulasi tersimpan.
                  </td>
                </tr>
              ) : (
                calculations.map((calculation) => (
                  <tr key={calculation.id}>
                    <td className="px-3 py-3 font-medium text-ink">{calculation.name}</td>
                    <td className="px-3 py-3 text-muted">{calculation.productName ?? "—"}</td>
                    <td className="px-3 py-3 tabular-nums">{calculation.yieldQuantity}</td>
                    <td className="px-3 py-3 tabular-nums">{formatIDR(calculation.hppPerUnitIdr)}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {calculation.recommendedPriceIdr === null ? "—" : formatIDR(calculation.recommendedPriceIdr)}
                    </td>
                    <td className="px-3 py-3 text-2xs text-muted">
                      {new Date(calculation.updatedAt).toLocaleDateString("id-ID")}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Link href={`/settings/hpp/${calculation.id}`} className="text-2xs font-medium text-ink underline">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
