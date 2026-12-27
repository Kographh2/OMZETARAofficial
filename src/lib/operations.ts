import { z } from "zod";

const id = z.string().uuid();
const amount = z.string().regex(/^[1-9]\d{0,11}$/);
const qty = z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).refine(x => /[1-9]/.test(x));
export const operation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("ingredient"), id, name: z.string().trim().min(1).max(120),
    unit: z.string().trim().min(1).max(30), qty, amount, stock: z.union([qty, z.literal("0")]).optional() }),
  z.object({ op: z.literal("restock"), id, ingredient: id, qty }),
  z.object({ op: z.literal("recipe"), id, ingredient: id, qty }),
  z.object({ op: z.literal("remove"), id, ingredient: id }),
  z.object({ op: z.literal("expense"), id, name: z.string().trim().min(1).max(120),
    date: z.string().date(), amount }),
]);

export interface OperationsReport {
  sales: string;
  fee: string;
  tax: string;
  cost: string;
  spent: string;
  count: number;
  estimated: number;
  missing: number;
  expenses: { id: string; name: string; amount: string; date: string }[];
  products: { id: string; name: string; cost: string | null }[];
  ingredients: { id: string; name: string; unit: string; pack_qty: number; pack_idr: number; stock: number; used: number }[];
  recipes: { product_id: string; ingredient_id: string; qty: number }[];
}

export function netProfit(r: Pick<OperationsReport, "sales"|"tax"|"fee"|"cost"|"spent">) {
  return BigInt(r.sales) - BigInt(r.tax) - BigInt(r.fee) - BigInt(r.cost) - BigInt(r.spent);
}
