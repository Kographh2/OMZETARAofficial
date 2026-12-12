import { describe, expect, it } from "vitest";
import { calculateHpp } from "./calculations";

const base = {
  name: "Es teh manis",
  yieldQuantity: 10,
  packagingCostIdr: 2_000,
  extraProductionCostIdr: 1_000,
  targetMarginPercent: 60,
  salePriceIdr: null,
  items: [
    { name: "Teh", unit: "gram", quantity: 200, unitPriceIdr: 50_000 },
    { name: "Gula", unit: "gram", quantity: 150, unitPriceIdr: 16_000 },
  ],
};

describe("calculateHpp", () => {
  it("sums materials, packaging and extra production cost", () => {
    const result = calculateHpp(base);
    expect(result.totalMaterialCostIdr).toBe(200 * 50_000 + 150 * 16_000);
    expect(result.totalPackagingCostIdr).toBe(2_000);
    expect(result.totalExtraProductionCostIdr).toBe(1_000);
    expect(result.totalProductionCostIdr).toBe(
      200 * 50_000 + 150 * 16_000 + 2_000 + 1_000,
    );
  });

  it("computes HPP per unit and the target-margin price", () => {
    const result = calculateHpp(base);
    const total = result.totalProductionCostIdr;
    expect(result.hppPerUnitIdr).toBe(Math.round(total / 10));
    expect(result.recommendedPriceIdr).toBe(Math.round((total / 10) / (1 - 0.6)));
  });

  it("distinguishes gross margin from markup", () => {
    const withPrice = calculateHpp({ ...base, salePriceIdr: 20_000 });
    const hpp = withPrice.hppPerUnitIdr;
    expect(withPrice.grossProfitPerUnitIdr).toBe(20_000 - hpp);
    expect(withPrice.grossMarginPercent).toBeCloseTo(((20_000 - hpp) / 20_000) * 100, 5);
    expect(withPrice.markupPercent).toBeCloseTo(((20_000 - hpp) / hpp) * 100, 5);
    expect(Math.abs((withPrice.markupPercent ?? 0) - (withPrice.grossMarginPercent ?? 0))).toBeGreaterThan(1);
  });

  it("rejects zero yield, no costs, and a 100% target margin", () => {
    expect(calculateHpp({ ...base, yieldQuantity: 0 }).isValid).toBe(false);
    expect(calculateHpp({ ...base, items: [], packagingCostIdr: 0, extraProductionCostIdr: 0 }).isValid).toBe(false);
    expect(calculateHpp({ ...base, targetMarginPercent: 100 }).isValid).toBe(false);
  });

  it("uses recommended price as an estimate when no sale price is provided", () => {
    const result = calculateHpp(base);
    expect(result.salePriceIdr).toBe(result.recommendedPriceIdr);
    expect(result.grossMarginPercent).toBeCloseTo(60, 5);
  });

  it("does not allow negative costs or quantities", () => {
    const result = calculateHpp({
      ...base,
      items: [{ name: "Gula", unit: "gram", quantity: -1, unitPriceIdr: 10_000 }],
    });
    expect(result.isValid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
