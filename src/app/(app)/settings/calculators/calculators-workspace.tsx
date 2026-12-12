"use client";

import { useMemo, useState } from "react";
import {
  calculateBep,
  calculateDiscount,
  calculateMargin,
  calculateProductPerformance,
  calculateProfitLoss,
  calculateTargetRevenue,
  type ProductPerformanceResult,
} from "@/lib/calculators/finance";
import { formatIDR } from "@/lib/utils";

function Field({ label, value, onChange, step = "1", min = 0 }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
  min?: number;
}) {
  return (
    <label className="block text-xs text-muted">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type="number"
        min={min}
        step={step}
        className="input-base mt-1"
      />
    </label>
  );
}

function Results({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded border border-line bg-paper px-3 py-2">
          <p className="text-2xs uppercase tracking-wider text-muted">{item.label}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{item.value}</p>
          {item.hint ? <p className="mt-0.5 text-2xs text-muted">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

function Errors({ errors }: { errors: string[] }) {
  if (errors.length === 0) return null;
  return <ul className="list-disc pl-4 text-xs text-danger">{errors.map((error) => <li key={error}>{error}</li>)}</ul>;
}

export function CalculatorsWorkspace({ products }: { products: ProductPerformanceResult[] }) {
  const [grossSales, setGrossSales] = useState("100000");
  const [hpp, setHpp] = useState("60000");
  const [operating, setOperating] = useState("15000");
  const [platformFee, setPlatformFee] = useState("50");
  const [tax, setTax] = useState("5000");
  const [serviceCharge, setServiceCharge] = useState("2000");

  const [costPrice, setCostPrice] = useState("40000");
  const [sellPrice, setSellPrice] = useState("50000");

  const [fixedCosts, setFixedCosts] = useState("10000000");
  const [variableCost, setVariableCost] = useState("5000");
  const [priceUnit, setPriceUnit] = useState("20000");

  const [originalPrice, setOriginalPrice] = useState("100000");
  const [discountPercent, setDiscountPercent] = useState("10");

  const [targetRevenue, setTargetRevenue] = useState("10000000");
  const [averageTransaction, setAverageTransaction] = useState("50000");

  const profitLoss = useMemo(() => calculateProfitLoss({
    grossSalesIdr: Number(grossSales) || 0,
    hppIdr: Number(hpp) || 0,
    operatingCostsIdr: Number(operating) || 0,
    platformFeeIdr: Number(platformFee) || 0,
    taxIdr: Number(tax) || 0,
    serviceChargeIdr: Number(serviceCharge) || 0,
  }), [grossSales, hpp, operating, platformFee, tax, serviceCharge]);

  const margin = useMemo(() => calculateMargin({ costPriceIdr: Number(costPrice) || 0, sellPriceIdr: Number(sellPrice) || 0 }), [costPrice, sellPrice]);
  const bep = useMemo(() => calculateBep({
    fixedCostsIdr: Number(fixedCosts) || 0,
    variableCostPerUnitIdr: Number(variableCost) || 0,
    pricePerUnitIdr: Number(priceUnit) || 0,
  }), [fixedCosts, variableCost, priceUnit]);
  const discount = useMemo(() => calculateDiscount({ originalPriceIdr: Number(originalPrice) || 0, discountPercent: Number(discountPercent) || 0 }), [originalPrice, discountPercent]);
  const target = useMemo(() => calculateTargetRevenue({ targetRevenueIdr: Number(targetRevenue) || 0, averageTransactionValueIdr: Number(averageTransaction) || 0 }), [targetRevenue, averageTransaction]);

  const performance = useMemo(() => calculateProductPerformance(products), [products]);

  return (
    <div className="space-y-6">
      <div className="rounded border border-dashed border-amber-300 bg-amber-50 p-3 text-2xs leading-5 text-amber-900">
        Bagian A–E adalah simulasi manual. Angka yang Anda masukkan bukan laporan transaksi nyata.
        Bagian F menggunakan data penjualan toko untuk periode yang dipilih.
      </div>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">A. Laba dan rugi</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Total penjualan (Rp)" value={grossSales} onChange={setGrossSales} />
          <Field label="Total HPP (Rp)" value={hpp} onChange={setHpp} />
          <Field label="Biaya operasional (Rp)" value={operating} onChange={setOperating} />
          <Field label="Biaya platform (Rp)" value={platformFee} onChange={setPlatformFee} />
          <Field label="Pajak (Rp)" value={tax} onChange={setTax} />
          <Field label="Service charge (Rp)" value={serviceCharge} onChange={setServiceCharge} />
        </div>
        <div className="mt-3">
          <Results
            items={[
              { label: "Laba kotor", value: formatIDR(profitLoss.grossProfitIdr) },
              { label: "Laba bersih", value: formatIDR(profitLoss.netProfitIdr) },
              { label: "Margin bersih", value: profitLoss.netMarginPercent === null ? "—" : `${profitLoss.netMarginPercent.toFixed(2)}%` },
              { label: "Valid", value: profitLoss.isValid ? "Ya" : "Tidak" },
            ]}
          />
        </div>
        <Errors errors={profitLoss.errors} />
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">B. Margin</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Harga modal (Rp)" value={costPrice} onChange={setCostPrice} />
          <Field label="Harga jual (Rp)" value={sellPrice} onChange={setSellPrice} />
        </div>
        <div className="mt-3">
          <Results
            items={[
              { label: "Keuntungan", value: formatIDR(margin.profitIdr) },
              { label: "Gross margin", value: margin.grossMarginPercent === null ? "—" : `${margin.grossMarginPercent.toFixed(2)}%` },
              { label: "Markup", value: margin.markupPercent === null ? "—" : `${margin.markupPercent.toFixed(2)}%` },
              { label: "Valid", value: margin.isValid ? "Ya" : "Tidak" },
            ]}
          />
        </div>
        <Errors errors={margin.errors} />
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">C. BEP (break-even point)</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Field label="Biaya tetap (Rp)" value={fixedCosts} onChange={setFixedCosts} />
          <Field label="Biaya variabel/unit (Rp)" value={variableCost} onChange={setVariableCost} />
          <Field label="Harga jual/unit (Rp)" value={priceUnit} onChange={setPriceUnit} />
        </div>
        <div className="mt-3">
          <Results
            items={[
              { label: "Kontribusi/unit", value: formatIDR(bep.contributionMarginPerUnitIdr) },
              { label: "BEP unit", value: bep.breakEvenUnits === null ? "—" : String(bep.breakEvenUnits) },
              { label: "BEP omzet", value: bep.breakEvenRevenueIdr === null ? "—" : formatIDR(bep.breakEvenRevenueIdr) },
              { label: "Valid", value: bep.isValid ? "Ya" : "Tidak" },
            ]}
          />
        </div>
        <Errors errors={bep.errors} />
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">D. Diskon</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Harga awal (Rp)" value={originalPrice} onChange={setOriginalPrice} />
          <Field label="Diskon (%)" value={discountPercent} onChange={setDiscountPercent} />
        </div>
        <div className="mt-3">
          <Results
            items={[
              { label: "Nominal diskon", value: formatIDR(discount.discountAmountIdr) },
              { label: "Harga akhir", value: formatIDR(discount.finalPriceIdr) },
              { label: "Valid", value: discount.isValid ? "Ya" : "Tidak" },
            ]}
          />
        </div>
        <Errors errors={discount.errors} />
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">E. Target omzet</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Target pendapatan (Rp)" value={targetRevenue} onChange={setTargetRevenue} />
          <Field label="Rata-rata nilai transaksi (Rp)" value={averageTransaction} onChange={setAverageTransaction} />
        </div>
        <div className="mt-3">
          <Results
            items={[
              { label: "Perkiraan transaksi", value: target.transactionCount === null ? "—" : String(target.transactionCount) },
              { label: "Valid", value: target.isValid ? "Ya" : "Tidak" },
            ]}
          />
        </div>
        <Errors errors={target.errors} />
      </section>

      <section className="rounded border border-line bg-white p-4">
        <h2 className="text-sm font-semibold text-ink">F. Performa produk (data aktual)</h2>
        <p className="mt-1 text-2xs leading-5 text-muted">
          Revenue dihitung dari item pesanan lunas. COGS memakai harga modal produk; isi cost produk
          agar margin akurat. Jika cost masih Rp0, margin akan tampak 100%.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-paper text-left text-2xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">Jual</th>
                <th className="px-3 py-2">COGS</th>
                <th className="px-3 py-2">Laba</th>
                <th className="px-3 py-2">Margin</th>
                <th className="px-3 py-2">Markup</th>
                <th className="px-3 py-2">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {performance.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-muted">Belum ada data penjualan untuk periode ini.</td></tr>
              ) : (
                performance.map((product) => (
                  <tr key={product.name}>
                    <td className="px-3 py-3 font-medium text-ink">{product.name}</td>
                    <td className="px-3 py-3 tabular-nums">{formatIDR(product.revenueIdr)}</td>
                    <td className="px-3 py-3 tabular-nums">{formatIDR(product.cogsIdr)}</td>
                    <td className="px-3 py-3 tabular-nums">{formatIDR(product.profitIdr)}</td>
                    <td className="px-3 py-3 tabular-nums">{product.grossMarginPercent === null ? "—" : `${product.grossMarginPercent.toFixed(1)}%`}</td>
                    <td className="px-3 py-3 tabular-nums">{product.markupPercent === null ? "—" : `${product.markupPercent.toFixed(1)}%`}</td>
                    <td className="px-3 py-3 tabular-nums">{product.quantity}</td>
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
