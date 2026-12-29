export type TenantRole = "cashier" | "tenant_admin";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface Branch {
  id: string;
  tenant_id: string;
  name: string;
  is_active: boolean;
}

export interface AccessEntry {
  id: string;
  name: string | null;
  slug: string | null;
  status: string | null;
  role: string;
  permissions: string[];
}

export interface SessionInfo {
  principal: unknown;
  access: AccessEntry[];
}

export interface CashierUser {
  id: string;
  email: string | null;
}

export interface CashierMe {
  logoUrl?:string|null;
  user: CashierUser | null;
  tenant: Tenant;
  branch: Branch | null;
  role: TenantRole;
  permissions: string[];
}

export interface Product {
  id: string;
  name: string;
  price_idr: number;
  image_path: string | null;
  is_available: boolean;
  stock_quantity: number | null;
  track_stock: boolean;
  category_id: string | null;
  sku?: string | null;
  barcode?: string | null;
  [key: string]: unknown;
}

export interface Category {
  id: string;
  name: string;
  sort_order: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price_idr: number;
  total_idr: number;
  product_name?: string | null;
  [key: string]: unknown;
}

export interface Payment {
  cash_portion_idr?: number;
  id: string;
  order_id: string;
  amount_idr: number;
  status: string;
  payment_method: string;
  paid_at: string | null;
  provider?: string | null;
  metadata?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface Order {
  id: string;
  order_number: string;
  status: string;
  total_idr: number;
  subtotal_idr: number;
  discount_idr: number;
  tax_idr: number;
  service_idr: number;
  paid_at: string | null;
  branch_id: string;
  created_at: string;
  customer_name?: string | null;
  notes?: string | null;
  items?: OrderItem[];
  payments?: Payment[];
  replayed?: boolean;
  [key: string]: unknown;
}

export interface CreateOrderRequest {
  source: "pos";
  order_type: "dine_in" | "takeaway" | "pickup";
  customer_name?: string | null;
  customer_contact?: string | null;
  notes?: string | null;
  items: Array<{ productId: string; quantity: number; optionValueIds?: string[] }>;
  discount?: { type: "percent" | "amount"; value: number } | null;
  payment_method: "cash" | "transfer" | "qris_sandbox" | "unpaid";
  payment_provider?: string | null;
  payment_reference?: string | null;
  idempotency_key: string;
}

export interface AuthSession {
  token_type: string;
  expires_at: number | null;
  access_token: string;
  refresh_token: string;
  user: { id: string; email: string | null };
}
