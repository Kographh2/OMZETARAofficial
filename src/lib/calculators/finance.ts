export interface ProfitLossInput {
  grossSalesIdr: number;
  hppIdr: number;
  operatingCostsIdr: number;
  platformFeeIdr: number;
  taxIdr: number;
  serviceChargeIdr: number;
}

export interface ProfitLossResult {
  grossProfitIdr: number;
  netProfitIdr: number;
  netMarginPercent: number | null;
  isValid: boolean;
  errors: string[];
}

export function calculateProfitLoss(input: ProfitLossInput): ProfitLossResult {
  const errors: string[] = [];
  const grossSales = Math.max(0, Math.round(input.grossSalesIdr || 0));
  const hpp = Math.max(0, Math.round(input.hppIdr || 0));
  const operating = Math.max(0, Math.round(input.operatingCostsIdr || 0));
  const platformFee = Math.max(0, Math.round(input.platformFeeIdr || 0));
  const tax = Math.max(0, Math.round(input.taxIdr || 0));
  const serviceCharge = Math.max(0, Math.round(input.serviceChargeIdr || 0));

  if (grossSales <= 0) errors.push("Total penjualan harus lebih dari nol.");
  if (hpp + operating + platformFee + tax + serviceCharge > grossSales) {
    errors.push("Total biaya melebihi total penjualan; laba bersih negatif.");
  }

  const grossProfit = grossSales - hpp - platformFee - tax;
  const netProfit = grossProfit - operating - serviceCharge;

  return {
    grossProfitIdr: grossProfit,
    netProfitIdr: netProfit,
    netMarginPercent: grossSales > 0 ? (netProfit / grossSales) * 100 : null,
    isValid: errors.length === 0,
    errors,
  };
}

export interface MarginInput {
  costPriceIdr: number;
  sellPriceIdr: number;
}

export interface MarginResult {
  profitIdr: number;
  grossMarginPercent: number | null;
  markupPercent: number | null;
  isValid: boolean;
  errors: string[];
}

export function calculateMargin(input: MarginInput): MarginResult {
  const errors: string[] = [];
  const cost = Math.max(0, Math.round(input.costPriceIdr || 0));
  const sell = Math.max(0, Math.round(input.sellPriceIdr || 0));
  if (sell <= 0) errors.push("Harga jual harus lebih dari nol.");
  if (cost < 0) errors.push("Harga modal tidak boleh negatif.");

  const profit = sell - cost;
  return {
    profitIdr: profit,
    grossMarginPercent: sell > 0 ? (profit / sell) * 100 : null,
    markupPercent: cost > 0 ? (profit / cost) * 100 : null,
    isValid: errors.length === 0,
    errors,
  };
}

export interface BepInput {
  fixedCostsIdr: number;
  variableCostPerUnitIdr: number;
  pricePerUnitIdr: number;
}

export interface BepResult {
  breakEvenUnits: number | null;
  breakEvenRevenueIdr: number | null;
  contributionMarginPerUnitIdr: number;
  isValid: boolean;
  errors: string[];
}

export function calculateBep(input: BepInput): BepResult {
  const errors: string[] = [];
  const fixed = Math.max(0, Math.round(input.fixedCostsIdr || 0));
  const variable = Math.max(0, Math.round(input.variableCostPerUnitIdr || 0));
  const price = Math.max(0, Math.round(input.pricePerUnitIdr || 0));
  const contribution = price - variable;

  if (fixed <= 0) errors.push("Biaya tetap harus lebih dari nol.");
  if (price <= 0) errors.push("Harga jual per unit harus lebih dari nol.");
  if (contribution <= 0) errors.push("Kontribusi per unit harus positif (harga jual > biaya variabel).");

  const units = contribution > 0 && fixed > 0 ? Math.ceil(fixed / contribution) : null;
  return {
    breakEvenUnits: units,
    breakEvenRevenueIdr: units === null ? null : units * price,
    contributionMarginPerUnitIdr: contribution,
    isValid: errors.length === 0,
    errors,
  };
}

export interface DiscountInput {
  originalPriceIdr: number;
  discountPercent: number;
}

export interface DiscountResult {
  discountAmountIdr: number;
  finalPriceIdr: number;
  isValid: boolean;
  errors: string[];
}

export function calculateDiscount(input: DiscountInput): DiscountResult {
  const errors: string[] = [];
  const original = Math.max(0, Math.round(input.originalPriceIdr || 0));
  const percent = Math.min(100, Math.max(0, Number(input.discountPercent) || 0));
  if (original <= 0) errors.push("Harga awal harus lebih dari nol.");
  const discountAmount = Math.round((original * percent) / 100);
  return {
    discountAmountIdr: discountAmount,
    finalPriceIdr: original - discountAmount,
    isValid: errors.length === 0,
    errors,
  };
}

export interface TargetRevenueInput {
  targetRevenueIdr: number;
  averageTransactionValueIdr: number;
}

export interface TargetRevenueResult {
  transactionCount: number | null;
  isValid: boolean;
  errors: string[];
}

export function calculateTargetRevenue(input: TargetRevenueInput): TargetRevenueResult {
  const errors: string[] = [];
  const target = Math.max(0, Math.round(input.targetRevenueIdr || 0));
  const average = Math.max(0, Math.round(input.averageTransactionValueIdr || 0));
  if (target <= 0) errors.push("Target pendapatan harus lebih dari nol.");
  if (average <= 0) errors.push("Rata-rata nilai transaksi harus lebih dari nol.");
  const count = target > 0 && average > 0 ? Math.ceil(target / average) : null;
  return { transactionCount: count, isValid: errors.length === 0, errors };
}

export interface ProductPerformanceInput {
  name: string;
  revenueIdr: number;
  cogsIdr: number;
  quantity: number;
}

export interface ProductPerformanceResult {
  name: string;
  revenueIdr: number;
  cogsIdr: number;
  profitIdr: number;
  grossMarginPercent: number | null;
  markupPercent: number | null;
  quantity: number;
}

export function calculateProductPerformance(
  products: ProductPerformanceInput[],
): ProductPerformanceResult[] {
  return products
    .map((product) => {
      const revenue = Math.max(0, Math.round(product.revenueIdr || 0));
      const cogs = Math.max(0, Math.round(product.cogsIdr || 0));
      const profit = revenue - cogs;
      return {
        name: product.name,
        revenueIdr: revenue,
        cogsIdr: cogs,
        profitIdr: profit,
        grossMarginPercent: revenue > 0 ? (profit / revenue) * 100 : null,
        markupPercent: cogs > 0 ? (profit / cogs) * 100 : null,
        quantity: Math.max(0, Math.round(product.quantity || 0)),
      };
    })
    .sort((a, b) => b.profitIdr - a.profitIdr);
}
