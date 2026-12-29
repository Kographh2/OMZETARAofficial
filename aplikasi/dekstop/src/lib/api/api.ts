import type { QrisTicket } from "../pos/qris";
import { ApiError, apiRequest } from "./client";
import type {
  AuthSession,
  CashierMe,
  Category,
  CreateOrderRequest,
  Order,
  Product,
  SessionInfo,
} from "../../types/api";

type OrderResponse = { order: Order; items: NonNullable<Order["items"]>; payments: NonNullable<Order["payments"]>; replayed?: boolean };

function readOrder(data: OrderResponse, expectedId?: string): Order {
  const order = data?.order;
  if (!order?.id || (expectedId && order.id !== expectedId) ||
      !Number.isSafeInteger(order.total_idr) || order.total_idr < 0) {
    throw new ApiError("INVALID_ORDER", "Pesanan belum terkonfirmasi. Periksa riwayat transaksi.", 502);
  }
  return {
    ...order,
    service_idr: Number(order.service_charge_idr ?? order.service_idr ?? 0),
    items: (data.items ?? []).map(item => ({
      ...item,
      product_name: String(item.product_name_snapshot ?? item.product_name ?? item.product_id),
      total_idr: Number(item.line_total_idr ?? item.total_idr),
    })),
    payments: data.payments ?? [],
    replayed: data.replayed,
  };
}

export const api = {
  login: (email: string, password: string) =>
    apiRequest<AuthSession>("/v1/auth/login", { method: "POST", body: { email, password } }),

  refresh: (refreshToken: string) =>
    apiRequest<AuthSession>("/v1/auth/refresh", {
      method: "POST",
      body: { refresh_token: refreshToken },
    }),

  session: (token: string) => apiRequest<SessionInfo>("/v1/auth/session", { token }),

  cashierMe: (token: string, tenantId: string, branchId?: string) =>
    apiRequest<CashierMe>("/v1/cashier/me", { token, tenantId, branchId }),

  products: (token: string, tenantId: string, query: { q?: string; categoryId?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.categoryId) params.set("category_id", query.categoryId);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return apiRequest<{ products: Product[] }>(`/v1/products${suffix}`, { token, tenantId });
  },

  categories: (token: string, tenantId: string) =>
    apiRequest<{ categories: Category[] }>("/v1/categories", { token, tenantId }),

  createOrder: (
    input: CreateOrderRequest,
    token: string,
    tenantId: string,
    idempotencyKey: string,
  ) =>
    apiRequest<OrderResponse>("/v1/orders", {
      method: "POST",
      body: input,
      token,
      tenantId,
      idempotencyKey,
    }).then(data => readOrder(data)),

  qrisAvailability: (token:string,tenantId:string) =>
    apiRequest<{environment:"sandbox"|"production";va?:boolean;qris?:boolean;care?:{qris:boolean;va:boolean}}>("/v1/payments/qris/availability",{token,tenantId}),

  qris: (orderId:string,token:string,tenantId:string,cashPortionIdr?:number) =>
    apiRequest<QrisTicket>("/v1/payments/qris",{
      method:"POST",body:{order_id:orderId,...(cashPortionIdr?{cash_portion_idr:cashPortionIdr}:{})},token,tenantId,idempotencyKey:"qris-"+orderId+(cashPortionIdr?"-"+cashPortionIdr:""),
    }),

  payCash: (
    orderId: string,
    input: { idempotencyKey: string; cashReceivedIdr?: number },
    token: string,
    tenantId: string,
  ) =>
    apiRequest<OrderResponse>(`/v1/orders/${encodeURIComponent(orderId)}/pay-cash`, {
      method: "POST",
      body: {
        idempotency_key: input.idempotencyKey,
        ...(input.cashReceivedIdr !== undefined
          ? { cash_received_idr: input.cashReceivedIdr }
          : {}),
      },
      token,
      tenantId,
      idempotencyKey: input.idempotencyKey,
    }).then(data => {
      const order = readOrder(data, orderId);
      if (!order.paid_at) throw new ApiError("PAYMENT_PENDING","Pembayaran belum terkonfirmasi. Periksa riwayat.",409);
      return order;
    }),

  orders: (token: string, tenantId: string, limit = 50) =>
    apiRequest<{ orders: Order[] }>(`/v1/orders?limit=${limit}`, { token, tenantId }),

  order: (orderId: string, token: string, tenantId: string) =>
    apiRequest<OrderResponse>(`/v1/orders/${encodeURIComponent(orderId)}`, { token, tenantId }).then(data => readOrder(data, orderId)),
};
