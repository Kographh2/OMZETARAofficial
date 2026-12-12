import type { CartModifierChoice, OrderTotals } from "@/lib/types";

export const PLATFORM_FEE_IDR = 50;
// Kept for legacy imports. Tax is never a hidden default: the caller must pass
// the tenant's configured percentage (0 when tax is disabled).
export const SALES_TAX_PERCENT = 0;

export interface TotalsLineInput {
  productId: string;
  unitPriceIdr: number;
  quantity: number;
  modifiers?: Pick<CartModifierChoice, "priceDeltaIdr">[];
}

export interface DiscountInput {
  type: "amount" | "percent";
  value: number;
}

export interface TotalsInput {
  lines: TotalsLineInput[];
  discount?: DiscountInput | null;
  taxPercent?: number;
  serviceChargePercent?: number;
  taxInclusive?: boolean;
}

export function toMinorUnits(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export function calculateLineUnitPrice(
  basePriceIdr: number,
  modifiers?: Pick<CartModifierChoice, "priceDeltaIdr">[] | null,
): number {
  const modifierTotal = (modifiers ?? []).reduce(
    (sum, modifier) => sum + Math.round(modifier.priceDeltaIdr),
    0,
  );
  return Math.max(0, Math.round(basePriceIdr) + modifierTotal);
}

export function calculateOrderTotals(input: TotalsInput): OrderTotals {
  const lines = input.lines.map((line) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const unitPriceIdr = calculateLineUnitPrice(line.unitPriceIdr, line.modifiers);
    return {
      productId: line.productId,
      quantity,
      unitPriceIdr,
      lineTotalIdr: Math.round(unitPriceIdr * quantity),
    };
  });

  const subtotalIdr = lines.reduce((sum, line) => sum + line.lineTotalIdr, 0);
  const discountInput = input.discount;
  let discountIdr = 0;
  if (discountInput && discountInput.value > 0) {
    if (discountInput.type === "percent") {
      const percent = Math.min(100, Math.max(0, discountInput.value));
      discountIdr = Math.round((subtotalIdr * percent) / 100);
    } else {
      discountIdr = Math.round(discountInput.value);
    }
  }
  discountIdr = Math.min(subtotalIdr, Math.max(0, discountIdr));

  const taxableBase = subtotalIdr - discountIdr;
  const servicePercent = Math.max(0, Number(input.serviceChargePercent) || 0);
  const taxPercent = Math.max(0, Number(input.taxPercent) || 0);
  const serviceChargeIdr = Math.round((taxableBase * servicePercent) / 100);

  let taxIdr = 0;
  let totalIdr = taxableBase + serviceChargeIdr;

  if (taxPercent > 0) {
    if (input.taxInclusive) {
      taxIdr = Math.round(taxableBase - taxableBase / (1 + taxPercent / 100));
      totalIdr = taxableBase + serviceChargeIdr;
    } else {
      taxIdr = Math.round((taxableBase * taxPercent) / 100);
      totalIdr = taxableBase + serviceChargeIdr + taxIdr;
    }
  } else {
    totalIdr = taxableBase + serviceChargeIdr;
  }

  // The platform fee is a tenant payout deduction, never a customer charge.
  // It is only collected when the buyer actually pays a non-zero amount.
  const platformFeeIdr =
    lines.some((line) => line.quantity > 0) && totalIdr > 0 ? PLATFORM_FEE_IDR : 0;

  return {
    subtotalIdr,
    discountIdr,
    taxIdr,
    serviceChargeIdr,
    platformFeeIdr,
    totalIdr: Math.max(0, Math.round(totalIdr)),
    netRevenueIdr: Math.max(0, Math.round(totalIdr) - platformFeeIdr),
    lines,
  };
}

export function computeChange(cashReceivedIdr: number, totalIdr: number): number {
  return Math.max(0, Math.round(cashReceivedIdr) - Math.round(totalIdr));
}
