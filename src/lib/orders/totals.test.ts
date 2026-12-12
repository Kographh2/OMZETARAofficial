import { describe, expect, it } from "vitest";
import {
  PLATFORM_FEE_IDR,
  SALES_TAX_PERCENT,
  calculateLineUnitPrice,
  calculateOrderTotals,
  computeChange,
} from "@/lib/orders/totals";

describe("calculateLineUnitPrice", () => {
  it("adds modifier deltas without floating point drift", () => {
    expect(calculateLineUnitPrice(15_000, [{ priceDeltaIdr: 2_500 }, { priceDeltaIdr: -1_000 }])).toBe(16_500);
  });

  it("never produces a negative unit price", () => {
    expect(calculateLineUnitPrice(1_000, [{ priceDeltaIdr: -5_000 }])).toBe(0);
  });
});

describe("calculateOrderTotals", () => {
  it("calculates subtotal and line quantities using integer rupiah", () => {
    const result = calculateOrderTotals({
      lines: [
        { productId: "a", unitPriceIdr: 12_500, quantity: 2 },
        { productId: "b", unitPriceIdr: 7_000, quantity: 3, modifiers: [{ priceDeltaIdr: 1_000 }] },
      ],
    });
    expect(result.subtotalIdr).toBe(49_000);
    expect(result.lines[1].lineTotalIdr).toBe(24_000);
    expect(result.platformFeeIdr).toBe(PLATFORM_FEE_IDR);
    expect(result.totalIdr).toBe(49_000);
    expect(result.netRevenueIdr).toBe(48_950);
    expect(Number.isInteger(result.totalIdr)).toBe(true);
  });

  it("does not add the platform fee to an empty cart", () => {
    const result = calculateOrderTotals({ lines: [] });
    expect(result.platformFeeIdr).toBe(0);
    expect(result.totalIdr).toBe(0);
  });

  it("uses the tenant tax rate without a hidden default and keeps the fee off the customer total", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 100_000, quantity: 1 }],
      taxPercent: SALES_TAX_PERCENT,
      taxInclusive: false,
    });
    expect(result.taxIdr).toBe(0);
    expect(result.platformFeeIdr).toBe(PLATFORM_FEE_IDR);
    expect(result.totalIdr).toBe(100_000);
    expect(result.netRevenueIdr).toBe(99_950);
  });

  it("charges no platform fee when the buyer pays zero", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 10_000, quantity: 1 }],
      discount: { type: "percent", value: 100 },
    });
    expect(result.discountIdr).toBe(10_000);
    expect(result.totalIdr).toBe(0);
    expect(result.platformFeeIdr).toBe(0);
    expect(result.netRevenueIdr).toBe(0);
  });

  it("matches the documented 100k / 5% tax / 2% service example", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 100_000, quantity: 1 }],
      serviceChargePercent: 2,
      taxPercent: 5,
      taxInclusive: false,
    });
    expect(result.taxIdr).toBe(5_000);
    expect(result.serviceChargeIdr).toBe(2_000);
    expect(result.totalIdr).toBe(107_000);
    expect(result.platformFeeIdr).toBe(PLATFORM_FEE_IDR);
    expect(result.netRevenueIdr).toBe(106_950);
  });

  it("caps percentage discounts at 100 percent and charges no fee on a zero total", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 10_000, quantity: 1 }],
      discount: { type: "percent", value: 150 },
    });
    expect(result.discountIdr).toBe(10_000);
    expect(result.totalIdr).toBe(0);
    expect(result.platformFeeIdr).toBe(0);
  });

  it("caps fixed discounts at subtotal and charges no fee on a zero total", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 10_000, quantity: 1 }],
      discount: { type: "amount", value: 99_000 },
    });
    expect(result.discountIdr).toBe(10_000);
    expect(result.totalIdr).toBe(0);
    expect(result.platformFeeIdr).toBe(0);
  });

  it("applies service charge then exclusive tax", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 100_000, quantity: 1 }],
      serviceChargePercent: 5,
      taxPercent: 10,
      taxInclusive: false,
    });
    expect(result.serviceChargeIdr).toBe(5_000);
    expect(result.taxIdr).toBe(10_000);
    expect(result.totalIdr).toBe(115_000);
    expect(result.platformFeeIdr).toBe(PLATFORM_FEE_IDR);
    expect(result.netRevenueIdr).toBe(114_950);
  });

  it("extracts inclusive tax from the merchandise total and keeps the fee separate", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 110_000, quantity: 1 }],
      taxPercent: 10,
      taxInclusive: true,
    });
    expect(result.totalIdr).toBe(110_000);
    expect(result.taxIdr).toBe(10_000);
    expect(result.platformFeeIdr).toBe(PLATFORM_FEE_IDR);
    expect(result.netRevenueIdr).toBe(109_950);
  });

  it("ignores non-finite quantities instead of producing NaN", () => {
    const result = calculateOrderTotals({
      lines: [{ productId: "a", unitPriceIdr: 5_000, quantity: Number.NaN }],
    });
    expect(result.totalIdr).toBe(0);
    expect(result.netRevenueIdr).toBe(0);
    expect(result.lines[0].lineTotalIdr).toBe(0);
  });
});

describe("computeChange", () => {
  it("returns zero when cash is insufficient", () => {
    expect(computeChange(10_000, 12_000)).toBe(0);
  });

  it("returns rounded change", () => {
    expect(computeChange(50_000.4, 23_500)).toBe(26_500);
  });
});
