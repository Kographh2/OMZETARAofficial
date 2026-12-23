import { apiRequest } from "./client";
import type {
  AuthSession,
  CashierMe,
  Category,
  CreateOrderRequest,
  Order,
  Product,
  SessionInfo,
} from "../../types/api";

type RequestOptions = {
  token?: string;
  tenantId?: string;
  branchId?: string;
  idempotencyKey?: string;
};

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
    apiRequest<Order>("/v1/orders", {
      method: "POST",
      body: input,
      token,
      tenantId,
      idempotencyKey,
    }),

  payCash: (
    orderId: string,
    input: { idempotencyKey: string; cashReceivedIdr?: number },
    token: string,
    tenantId: string,
  ) =>
    apiRequest<Order>(`/v1/orders/${encodeURIComponent(orderId)}/pay-cash`, {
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
    }),

  orders: (token: string, tenantId: string, limit = 50) =>
    apiRequest<{ orders: Order[] }>(`/v1/orders?limit=${limit}`, { token, tenantId }),

  order: (orderId: string, token: string, tenantId: string) =>
    apiRequest<Order>(`/v1/orders/${encodeURIComponent(orderId)}`, { token, tenantId }),
};