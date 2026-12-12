import { describe, expect, it } from "vitest";
import {
  calculateBep,
  calculateDiscount,
  calculateMargin,
  calculateProductPerformance,
  calculateProfitLoss,
  calculateTargetRevenue,
} from "./finance";

describe("calculateProfitLoss", () => {
  it("subtracts platform fee, tax, operating costs and service charge", () => {
    const result = calculateProfitLoss({
      grossSalesIdr: 100_000,
      hppIdr: 60_000,
      operatingCostsIdr: 15_000,
      platformFeeIdr: 50,
      taxIdr: 5_000,
      serviceChargeIdr: 2_000,
    });
    expect(result.grossProfitIdr).toBe(34_950);
    expect(result.netProfitIdr).toBe(17_950);
    expect(result.netMarginPercent).toBeCloseTo(17.95, 5);
    expect(result.isValid).toBe(true);
  });

  it("rejects costs above sales with a clear error", () => {
    const result = calculateProfitLoss({
      grossSalesIdr: 10_000,
      hppIdr: 12_000,
      operatingCostsIdr: 0,
      platformFeeIdr: 0,
      taxIdr: 0,
      serviceChargeIdr: 0,
    });
    expect(result.isValid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("calculateMargin", () => {
  it("separates margin and markup", () => {
    const result = calculateMargin({ costPriceIdr: 40_000, sellPriceIdr: 50_000 });
    expect(result.profitIdr).toBe(10_000);
    expect(result.grossMarginPercent).toBeCloseTo(20, 5);
    expect(result.markupPercent).toBeCloseTo(25, 5);
  });
});

describe("calculateBep", () => {
  it("rounds up to the next whole unit", () => {
    const result = calculateBep({
      fixedCostsIdr: 10_000_000,
      variableCostPerUnitIdr: 5_000,
      pricePerUnitIdr: 20_000,
    });
    expect(result.contributionMarginPerUnitIdr).toBe(15_000);
    expect(result.breakEvenUnits).toBe(667);
    expect(result.breakEvenRevenueIdr).toBe(13_340_000);
  });

  it("rejects a non-positive contribution margin", () => {
    const result = calculateBep({
      fixedCostsIdr: 1_000_000,
      variableCostPerUnitIdr: 25_000,
      pricePerUnitIdr: 20_000,
    });
    expect(result.isValid).toBe(false);
    expect(result.breakEvenUnits).toBeNull();
  });
});

describe("calculateDiscount", () => {
  it("computes the discount and final price", () => {
    const result = calculateDiscount({ originalPriceIdr: 100_000, discountPercent: 10 });
    expect(result.discountAmountIdr).toBe(10_000);
    expect(result.finalPriceIdr).toBe(90_000);
  });

  it("caps the discount at 100 percent", () => {
    const result = calculateDiscount({ originalPriceIdr: 50_000, discountPercent: 150 });
    expect(result.finalPriceIdr).toBe(0);
  });
});

describe("calculateTargetRevenue", () => {
  it("estimates the number of transactions", () => {
    const result = calculateTargetRevenue({ targetRevenueIdr: 10_000_000, averageTransactionValueIdr: 50_000 });
    expect(result.transactionCount).toBe(200);
  });

  it("requires a positive average transaction value", () => {
    expect(calculateTargetRevenue({ targetRevenueIdr: 1_000_000, averageTransactionValueIdr: 0 }).isValid).toBe(false);
  });
});

describe("calculateProductPerformance", () => {
  it("sorts by profit and computes margin and markup", () => {
    const results = calculateProductPerformance([
      { name: "A", revenueIdr: 100_000, cogsIdr: 60_000, quantity: 10 },
      { name: "B", revenueIdr: 80_000, cogsIdr: 20_000, quantity: 4 },
    ]);
    expect(results[0].name).toBe("B");
    expect(results[0].profitIdr).toBe(60_000);
    expect(results[0].grossMarginPercent).toBeCloseTo(75, 5);
    expect(results[1].grossMarginPercent).toBeCloseTo(40, 5);
  });
});
