"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { calculateHpp, type HppCalculationInput } from "@/lib/hpp/calculations";
import { formatIDR } from "@/lib/utils";
import {
  deleteCalculationAction,
  recalculateCalculationAction,
  saveCalculationAction,
  type HppState,
} from "./actions";
import { parseHppFormData } from "@/lib/hpp/parse-form";

export type HppOption = { id: string; name: string; unit: string; latestPriceIdr: number | null };

export type HppInitial = {
  id: string | null;
  name: string;
  productId: string | null;
  yieldQuantity: number;
  packagingCostIdr: number;
  extraProductionCostIdr: number;
  targetMarginPercent: number;
  salePriceIdr: number | null;
  items: {
    id: string;
    name: string;
    unit: string;
    quantity: number;
    unitPriceIdr: number;
    rawMaterialId: string | null;
  }[];
};

const emptyItem = {
  name: "",
  unit: "pcs",
  quantity: 1,
  unitPriceIdr: 0,
  rawMaterialId: null as string | null,
};

export function CalculationForm({
  initial,
  materials,
  products,
}: {
  initial: HppInitial | null;
  materials: HppOption[];
  products: { id: string; name: string; price_idr: number }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<HppState>({ ok: false, message: "" });
  const [name, setName] = useState(initial?.name ?? "");
  const [productId, setProductId] = useState<string | null>(initial?.productId ?? null);
  const [yieldQuantity, setYieldQuantity] = useState(String(initial?.yieldQuantity ?? 1));
  const [packaging, setPackaging] = useState(String(initial?.packagingCostIdr ?? 0));
  const [extra, setExtra] = useState(String(initial?.extraProductionCostIdr ?? 0));
  const [margin, setMargin] = useState(String(initial?.targetMarginPercent ?? 60));
  const [salePrice, setSalePrice] = useState(initial?.salePriceIdr === null ? "" : String(initial?.salePriceIdr ?? ""));
  const [items, setItems] = useState<Array<typeof emptyItem>>(initial?.items.length ? initial.items.map((item) => ({ ...item })) : [{ ...emptyItem }]);

  const result = useMemo(() => {
    const input: HppCalculationInput = {
      name,
      yieldQuantity: Number(yieldQuantity) || 0,
      packagingCostIdr: Math.round(Number(packaging) || 0),
      extraProductionCostIdr: Math.round(Number(extra) || 0),
      targetMarginPercent: Number(margin) || 0,
      salePriceIdr: salePrice === "" ? null : Math.round(Number(salePrice) || 0),
      items: items.map((item) => ({
        name: item.name,
        unit: item.unit,
        quantity: Number(item.quantity) || 0,
        unitPriceIdr: Math.round(Number(item.unitPriceIdr) || 0),
      })),
    };
    return calculateHpp(input);
  }, [name, yieldQuantity, packaging, extra, margin, salePrice, items]);

  function updateItem(index: number, patch: Partial<typeof emptyItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function submit() {
    const formData = new FormData();
    formData.set("calculationId", initial?.id ?? "");
    formData.set("productId", productId ?? "");
    formData.set("name", name);
    formData.set("yieldQuantity", yieldQuantity);
    formData.set("packagingCostIdr", packaging);
    formData.set("extraProductionCostIdr", extra);
    formData.set("targetMarginPercent", margin);
    formData.set("salePriceIdr", salePrice);
    formData.set("itemCount", String(items.length));
    items.forEach((item, index) => {
      formData.set(`itemName_${index}`, item.name);
      formData.set(`itemUnit_${index}`, item.unit);
      formData.set(`itemQuantity_${index}`, String(item.quantity));
      formData.set(`itemPrice_${index}`, String(item.unitPriceIdr));
      formData.set(`itemMaterial_${index}`, item.rawMaterialId ?? "");
    });

    startTransition(async () => {
      const result = await saveCalculationAction(parseHppFormData(formData));
      setState(result);
      if (result.ok) router.refresh();
    });
  }

  function recalculate() {
    const id = initial?.id;
    if (!id) return;
    startTransition(async () => {
      const result = await recalculateCalculationAction(id);
      setState(result);
      if (result.ok) router.refresh();
    });
  }

  function remove() {
    const id = initial?.id;
    if (!id) return;
    if (!window.confirm("Hapus kalkulasi HPP ini? Riwayat harga bahan baku tetap ada.")) return;
    startTransition(async () => {
      const result = await deleteCalculationAction(id);
      setState(result);
      if (result.ok) router.push("/settings/hpp");
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm text-ink">
          Nama kalkulasi
          <input value={name} onChange={(event) => setName(event.target.value)} className="input-base mt-1" placeholder="Es teh manis" />
        </label>
        <label className="block text-sm text-ink">
          Produk / menu (opsional)
          <select value={productId ?? ""} onChange={(event) => setProductId(event.target.value || null)} className="input-base mt-1">
            <option value="">Tidak dikaitkan</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · Rp{product.price_idr.toLocaleString("id-ID")}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-ink">
          Jumlah hasil produksi
          <input value={yieldQuantity} onChange={(event) => setYieldQuantity(event.target.value)} type="number" min={0.001} step="any" className="input-base mt-1" />
        </label>
        <label className="block text-sm text-ink">
          Target margin (%)
          <input value={margin} onChange={(event) => setMargin(event.target.value)} type="number" min={0} max={99.99} step="0.01" className="input-base mt-1" />
        </label>
        <label className="block text-sm text-ink">
          Biaya kemasan (Rp)
          <input value={packaging} onChange={(event) => setPackaging(event.target.value)} type="number" min={0} step="1" className="input-base mt-1" />
        </label>
        <label className="block text-sm text-ink">
          Biaya tambahan produksi (Rp)
          <input value={extra} onChange={(event) => setExtra(event.target.value)} type="number" min={0} step="1" className="input-base mt-1" />
        </label>
        <label className="block text-sm text-ink">
          Harga jual (Rp, opsional)
          <input value={salePrice} onChange={(event) => setSalePrice(event.target.value)} type="number" min={0} step="1" className="input-base mt-1" placeholder="Kosong = pakai harga target" />
        </label>
      </div>

      <div className="overflow-x-auto rounded border border-line">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="bg-paper text-left text-2xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-3 py-2">Bahan baku</th>
              <th className="px-3 py-2">Satuan</th>
              <th className="px-3 py-2">Jumlah</th>
              <th className="px-3 py-2">Harga satuan (Rp)</th>
              <th className="px-3 py-2">Subtotal (Rp)</th>
              <th className="px-3 py-2">Link bahan baku</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item, index) => (
              <tr key={index}>
                <td className="px-3 py-2">
                  <input value={item.name} onChange={(event) => updateItem(index, { name: event.target.value })} className="input-base" placeholder="Nama bahan" />
                </td>
                <td className="px-3 py-2">
                  <input value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })} className="input-base w-24" placeholder="gram" />
                </td>
                <td className="px-3 py-2">
                  <input value={String(item.quantity)} onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })} type="number" min={0} step="any" className="input-base w-28" />
                </td>
                <td className="px-3 py-2">
                  <input value={String(item.unitPriceIdr)} onChange={(event) => updateItem(index, { unitPriceIdr: Number(event.target.value) })} type="number" min={0} step="1" className="input-base w-32" />
                </td>
                <td className="px-3 py-2 font-semibold tabular-nums">
                  {formatIDR(Math.round((Number(item.quantity) || 0) * (Number(item.unitPriceIdr) || 0)))}
                </td>
                <td className="px-3 py-2">
                  <select
                    value={item.rawMaterialId ?? ""}
                    onChange={(event) => {
                      const materialId = event.target.value || null;
                      const material = materials.find((option) => option.id === materialId);
                      updateItem(index, {
                        rawMaterialId: materialId,
                        ...(material ? { name: material.name, unit: material.unit, unitPriceIdr: material.latestPriceIdr ?? 0 } : {}),
                      });
                    }}
                    className="input-base max-w-[220px]"
                  >
                    <option value="">Manual</option>
                    {materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.name} · {material.unit} · Rp{(material.latestPriceIdr ?? 0).toLocaleString("id-ID")}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <button type="button" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="text-2xs text-danger">
                    Hapus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setItems((current) => [...current, { ...emptyItem }])} className="btn-secondary text-xs">
          Tambah bahan
        </button>
        <button type="button" onClick={submit} disabled={pending} className="btn-primary text-xs">
          {pending ? "Menyimpan..." : initial?.id ? "Simpan perubahan" : "Simpan kalkulasi"}
        </button>
        {initial?.id ? (
          <>
            <button type="button" onClick={recalculate} disabled={pending} className="btn-secondary text-xs">
              Hitung ulang dari harga bahan baku
            </button>
            <button type="button" onClick={remove} disabled={pending} className="text-xs text-danger">
              Hapus kalkulasi
            </button>
          </>
        ) : null}
      </div>

      {state.message ? (
        <p role="status" className={`text-xs ${state.ok ? "text-positive" : "text-danger"}`}>{state.message}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Result label="Total biaya bahan" value={formatIDR(result.totalMaterialCostIdr)} />
        <Result label="Total biaya produksi" value={formatIDR(result.totalProductionCostIdr)} />
        <Result label="HPP per unit" value={formatIDR(result.hppPerUnitIdr)} />
        <Result label="Harga jual target" value={result.recommendedPriceIdr === null ? "—" : formatIDR(result.recommendedPriceIdr)} />
        <Result label="Harga jual dipakai" value={result.salePriceIdr === null ? "—" : formatIDR(result.salePriceIdr)} />
        <Result label="Laba kotor per unit" value={result.grossProfitPerUnitIdr === null ? "—" : formatIDR(result.grossProfitPerUnitIdr)} />
        <Result label="Margin kotor" value={result.grossMarginPercent === null ? "—" : `${result.grossMarginPercent.toFixed(2)}%`} />
        <Result label="Markup" value={result.markupPercent === null ? "—" : `${result.markupPercent.toFixed(2)}%`} />
      </div>

      {result.isValid ? (
        <p className="text-2xs leading-5 text-muted">
          Rumus: HPP/unit = total biaya produksi ÷ jumlah hasil. Harga jual target = HPP/unit ÷ (1 − margin target).
          Margin dan markup berbeda: margin dibagi harga jual, markup dibagi HPP. Simpan hanya menyimpan
          kalkulasi ini; harga jual produk tidak diubah otomatis.
        </p>
      ) : (
        <ul className="list-disc pl-4 text-xs text-danger">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-paper px-3 py-2">
      <p className="text-2xs uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}
