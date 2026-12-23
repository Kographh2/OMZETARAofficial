import type { Product } from "../../types/api";

export interface CartLine {
  product: Product;
  quantity: number;
}

export const MAX_QUANTITY = 99;

export function addToCart(lines: CartLine[], product: Product, quantity = 1): CartLine[] {
  const existing = lines.find((line) => line.product.id === product.id);
  if (existing) {
    return lines.map((line) =>
      line.product.id === product.id
        ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + quantity) }
        : line,
    );
  }
  return [...lines, { product, quantity: Math.max(1, quantity) }];
}

export function setQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  if (quantity <= 0) return removeFromCart(lines, productId);
  return lines.map((line) =>
    line.product.id === productId
      ? { ...line, quantity: Math.min(MAX_QUANTITY, Math.floor(quantity)) }
      : line,
  );
}

export function removeFromCart(lines: CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.product.id !== productId);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce(
    (total, line) => total + line.product.price_idr * line.quantity,
    0,
  );
}

export function stockLimit(product: Product): number | null {
  if (!product.track_stock || product.stock_quantity === null || product.stock_quantity === undefined) {
    return null;
  }
  return Math.max(0, Math.floor(product.stock_quantity));
}

export function isProductUnavailable(product: Product): boolean {
  return !product.is_available;
}

export function canAdd(product: Product, currentQuantity: number, quantity = 1): boolean {
  if (isProductUnavailable(product)) return false;
  const limit = stockLimit(product);
  if (limit === null) return true;
  return currentQuantity + quantity <= limit;
}