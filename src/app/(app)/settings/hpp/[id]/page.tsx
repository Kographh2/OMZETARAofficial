import Link from "next/link";
import { notFound } from "next/navigation";
import { loadHppData } from "../data";
import { CalculationForm } from "../calculation-form";

export default async function EditCalculationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { initial, materials, products } = await loadHppData(id);
  if (!initial) notFound();

  return (
    <div className="space-y-4">
      <div>
        <Link href="/settings/hpp" className="text-2xs text-muted underline">
          ← Kembali ke kalkulator HPP
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink">Edit kalkulasi HPP</h1>
      </div>
      <section className="rounded border border-line bg-white p-4">
        <CalculationForm initial={initial} materials={materials} products={products} />
      </section>
    </div>
  );
}
