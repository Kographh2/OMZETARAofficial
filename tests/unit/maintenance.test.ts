import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
const status = vi.hoisted(() => vi.fn());
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    rpc: (name: string) => ({
      abortSignal: () => ({ data: status(name), error: null }),
    }),
  }),
}));
vi.mock("@/lib/config", () => ({
  getPublicSupabaseConfig: () => ({
    url: "https://test.invalid",
    anonKey: "test",
  }),
  getRootDomain: () => "omzetara.biz.id",
}));
const state = {
  web: true,
  app: false,
  exempt: false,
  status: "working",
  revision: "c55d4df7-a0a2-455f-afdd-3f9c0ab48089",
  message: "",
};
const testRequest = (path: string, method = "GET") =>
  middleware(new NextRequest("https://www.omzetara.biz.id" + path, { method }));
describe("Pemeliharaan", () => {
  it.each([
    "/",
    "/dashboard",
    "/pos",
    "/order/kedai",
    "/super-admin/settings",
    "/qris/app/dekstop",
  ])("menahan %s untuk pengguna biasa", async (path) => {
    status.mockReturnValue(state);
    const res = await testRequest(path + "?exempt=true");
    expect(res.status).toBe(503);
    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "https://www.omzetara.biz.id/maintenance",
    );
    expect(res.headers.get("retry-after")).toBe("60");
  });
  it.each([
    "/login",
    "/auth/callback",
    "/api/payments/webhook/binderpay",
    "/api/maintenance",
    "/api/app-news",
    "/maintenance",
    "/status",
    "/v1/orders",
    "/icons/icon-192.png",
  ])("menjaga %s", async (path) => {
    status.mockReturnValue(state);
    expect((await testRequest(path)).status).toBe(200);
  });
  it("hanya membebaskan admin terverifikasi dan memisahkan kanal aplikasi", async () => {
    status.mockReturnValue({ ...state, exempt: true });
    expect((await testRequest("/dashboard")).status).toBe(200);
    status.mockReturnValue({ ...state, app: true, web: false });
    expect((await testRequest("/order/kedai")).status).toBe(200);
    status.mockReturnValue(state);
    expect((await testRequest("/dashboard", "POST")).status).toBe(503);
  });
});
