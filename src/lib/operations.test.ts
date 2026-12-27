import { expect, it } from "vitest";
import { netProfit, operation } from "./operations";

const id = "abde1234-aaaa-4aaa-aaaa-123456789012";

it("uses full order totals once, including split cash, and keeps negative profit", () => {
  expect(netProfit({ sales:"100000", fee:"1000", tax:"9000", cost:"60000", spent:"35000" })).toBe(-5000n);
  expect(netProfit({ sales:"9007199254740993", fee:"0", tax:"0", cost:"1", spent:"0" })).toBe(9007199254740992n);
});

it("rejects fractional rupiah and impossible dates and strips tenant input", () => {
  const data = { op:"expense", id, name:"Gas", amount:"5000", date:"2026-02-28" };
  expect(operation.parse({ ...data, tenant_id:id })).toEqual(data);
  for (const amount of ["0","-1","1.5","1e2"]) expect(operation.safeParse({ ...data, amount }).success).toBe(false);
  expect(operation.safeParse({ ...data, date:"2026-02-29" }).success).toBe(false);
});

it("allows positive recipe quantities up to three decimal places", () => {
  const recipe = { op:"recipe", id, ingredient:id, qty:"0.001" };
  expect(operation.parse(recipe)).toEqual(recipe);
  for (const qty of ["0.000","0.0001","-5"]) expect(operation.safeParse({ ...recipe, qty }).success).toBe(false);
});

it("separates initial stock from positive replenishment quantities", () => {
  const material = { op:"ingredient", id, name:"Kopi", unit:"g", qty:"1000", amount:"80000", stock:"0" };
  expect(operation.parse(material)).toEqual(material);
  expect(operation.safeParse({ ...material, stock:"-1" }).success).toBe(false);
  const refill = { op:"restock", id, ingredient:id, qty:"2.125" };
  expect(operation.parse(refill)).toEqual(refill);
  expect(operation.safeParse({ ...refill, qty:"0" }).success).toBe(false);
});
