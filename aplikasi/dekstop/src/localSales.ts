import type { CashierMe, Product } from "./types/api";
import { canAdd, MAX_QUANTITY, type CartLine } from "./lib/pos/cart";
import { buildOrderInput, canPayCash } from "./lib/pos/checkout";
import type { api } from "./lib/api/api";

export function localScope(me: CashierMe | null) {
  return me?.branch && me.user?.id
    ? "omzetara:register:v1:" +
        JSON.stringify([me.tenant.id, me.branch.id, me.user.id])
    : "";
}

export type Basket = {
  notes?: string;
  id: string;
  at: number;
  total: number;
  lines: {
    productId: string;
    name: string;
    quantity: number;
  }[];
};

export type Sale = Basket & {
  payment: string;
  received: number;
  orderId?: string;
  number?: string;
  attempts: number;
  next: number | null;
  done?: boolean;
  log: { at: number; message: string }[];
};

export function restore(basket: Basket, products: Product[]): CartLine[] {
  return basket.lines.map(({ productId, quantity, name }) => {
    const product = products.find((p) => p.id === productId);
    if (
      !product ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY ||
      !canAdd(product, 0, quantity)
    )
      throw new Error(name + " tidak tersedia atau stok kurang.");
    return { product, quantity };
  });
}

export class Review extends Error {}

export async function syncSale(
  client: Pick<typeof api, "createOrder" | "order" | "payCash">,
  sale: Sale,
  token: string,
  tenant: string,
  branch: string,
  checkpoint: () => void,
  active: () => boolean,
) {
  if (!canPayCash(sale.total, sale.received))
    throw new Review("Nominal tunai tidak valid.");
  const order = sale.orderId
    ? await client.order(sale.orderId, token, tenant)
    : await client.createOrder(
        buildOrderInput({
          branchId: branch,
          notes: sale.notes,
          items: sale.lines,
          idempotencyKey: sale.id,
        }),
        token,
        tenant,
        sale.id,
      );
  if (!active()) return;
  if (order.branch_id !== branch) throw new Review("Cabang pesanan berbeda.");
  sale.orderId = order.id;
  sale.number = order.order_number;
  checkpoint();
  if (order.total_idr !== sale.total)
    throw new Review("Total server berbeda. Periksa riwayat.");
  if (order.status === "cancelled") throw new Review("Pesanan dibatalkan.");
  if (!order.paid_at && order.payments?.some((p) => p.status === "paid"))
    throw new Review("Ada pembayaran sebagian. Periksa riwayat.");
  const result = order.paid_at
    ? order
    : await client.payCash(
        order.id,
        {
          idempotencyKey: sale.payment,
          cashReceivedIdr: sale.received,
        },
        token,
        tenant,
      );
  if (
    !result.paid_at ||
    !result.payments?.some(
      (p) =>
        p.payment_method === "cash" &&
        p.status === "paid" &&
        p.amount_idr === sale.total,
    )
  )
    throw new Review("Tunai penuh belum terverifikasi. Periksa riwayat.");
  sale.done = true;
}
