export interface HppMaterialInput {
  name: string;
  unit: string;
  quantity: number;
  unitPriceIdr: number;
}

export interface HppCalculationInput {
  name: string;
  yieldQuantity: number;
  packagingCostIdr: number;
  extraProductionCostIdr: number;
  targetMarginPercent: number;
  salePriceIdr: number | null;
  items: HppMaterialInput[];
}

export interface HppCalculationResult {
  totalMaterialCostIdr: number;
  totalPackagingCostIdr: number;
  totalExtraProductionCostIdr: number;
  totalProductionCostIdr: number;
  hppPerUnitIdr: number;
  recommendedPriceIdr: number | null;
  salePriceIdr: number | null;
  grossProfitPerUnitIdr: number | null;
  grossMarginPercent: number | null;
  markupPercent: number | null;
  isValid: boolean;
  errors: string[];
}

const round = (value: number): number => Math.round(value);

export function calculateHpp(input: HppCalculationInput): HppCalculationResult {
  const errors: string[] = [];
  const yieldQuantity = Number(input.yieldQuantity);
  const packaging = Math.max(0, Math.round(Number(input.packagingCostIdr) || 0));
  const extra = Math.max(0, Math.round(Number(input.extraProductionCostIdr) || 0));
  const targetMargin = Math.min(100, Math.max(0, Number(input.targetMarginPercent) || 0));

  if (!Number.isFinite(yieldQuantity) || yieldQuantity <= 0) {
    errors.push("Jumlah hasil produksi harus lebih dari nol.");
  }
  if (input.items.length === 0 && packaging === 0 && extra === 0) {
    errors.push("Tambahkan minimal satu bahan baku atau biaya kemasan/tambahan produksi.");
  }
  if (targetMargin >= 100) {
    errors.push("Target margin harus lebih kecil dari 100%.");
  }

  let totalMaterialCost = 0;
  for (const item of input.items) {
    const quantity = Number(item.quantity);
    const unitPrice = Math.max(0, Math.round(Number(item.unitPriceIdr) || 0));
    if (!Number.isFinite(quantity) || quantity < 0) {
      errors.push(`Jumlah bahan "${item.name || "tanpa nama"}" tidak valid.`);
      continue;
    }
    totalMaterialCost += round(quantity * unitPrice);
  }

  const totalProductionCost = totalMaterialCost + packaging + extra;
  const hppPerUnit = Number.isFinite(yieldQuantity) && yieldQuantity > 0 ? totalProductionCost / yieldQuantity : 0;

  const recommendedPriceIdr =
    targetMargin < 100 && hppPerUnit > 0 ? round(hppPerUnit / (1 - targetMargin / 100)) : null;

  const rawSalePrice =
    input.salePriceIdr === null || input.salePriceIdr === undefined
      ? null
      : Math.max(0, Math.round(Number(input.salePriceIdr) || 0));
  const salePriceIdr = rawSalePrice !== null && rawSalePrice > 0 ? rawSalePrice : recommendedPriceIdr;

  let grossProfitPerUnitIdr: number | null = null;
  let grossMarginPercent: number | null = null;
  let markupPercent: number | null = null;

  if (salePriceIdr !== null && salePriceIdr > 0) {
    grossProfitPerUnitIdr = salePriceIdr - hppPerUnit;
    grossMarginPercent = salePriceIdr > 0 ? (grossProfitPerUnitIdr / salePriceIdr) * 100 : null;
    markupPercent = hppPerUnit > 0 ? (grossProfitPerUnitIdr / hppPerUnit) * 100 : null;
  }

  if (errors.length === 0 && hppPerUnit <= 0) {
    errors.push("Total biaya produksi harus lebih dari nol.");
  }

  return {
    totalMaterialCostIdr: totalMaterialCost,
    totalPackagingCostIdr: packaging,
    totalExtraProductionCostIdr: extra,
    totalProductionCostIdr: totalProductionCost,
    hppPerUnitIdr: round(hppPerUnit),
    recommendedPriceIdr,
    salePriceIdr,
    grossProfitPerUnitIdr: grossProfitPerUnitIdr === null ? null : round(grossProfitPerUnitIdr),
    grossMarginPercent: grossMarginPercent === null ? null : grossMarginPercent,
    markupPercent: markupPercent === null ? null : markupPercent,
    isValid: errors.length === 0,
    errors,
  };
}
