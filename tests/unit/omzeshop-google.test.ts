import { it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../../src/app/omzeshop/auth/google/route";
import { GET } from "../../src/app/omzeshop/auth/callback/route";
const { oauth, exchange, signOut, rpc } = vi.hoisted(() => ({
  oauth: vi.fn(),
  exchange: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../src/omzeshop/server", () => ({
  shopAuth: async () => ({
    auth: { signInWithOAuth: oauth, exchangeCodeForSession: exchange, signOut },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
const host = "store.omzetara.biz.id",
  origin = "https://" + host;
const req = (path: string, method = "GET", from = origin) =>
  new NextRequest(origin + path, {
    method,
    headers: { origin: from, host, cookie: "os-next=keranjang" },
  });
it("menolak inisiasi dari situs lain", async () => {
  expect(
    (await POST(req("/auth/google", "POST", "https://example.org"))).status,
  ).toBe(403);
  expect(oauth).not.toHaveBeenCalled();
});
it("mengarahkan Google kembali hanya ke domain toko", async () => {
  oauth.mockResolvedValue({ data: { url: "https://example.org/oauth" } });
  const r = await POST(req("/auth/google?next=https://example.org", "POST"));
  expect(r.headers.get("set-cookie")).toContain("os-next=akun");
  expect(oauth.mock.calls[0][0].options.redirectTo).toBe(
    origin + "/auth/callback",
  );
});
it("akun terblokir keluar dan pengguna terverifikasi kembali ke keranjang", async () => {
  exchange.mockResolvedValue({
    data: {
      user: {
        id: "member",
        email: "buyer@example.org",
        email_confirmed_at: "2026-01-01",
      },
    },
  });
  rpc
    .mockResolvedValueOnce({ error: {} })
    .mockResolvedValueOnce({ error: null });
  const cb = () => GET(req("/auth/callback?code=example"));
  expect((await cb()).headers.get("location")).toBe(
    origin + "/masuk?google=error",
  );
  expect(signOut).toHaveBeenCalled();
  expect((await cb()).headers.get("location")).toBe(origin + "/keranjang");
  expect(rpc).toHaveBeenCalledWith("shop_run_v1", {
    a: "member",
    op: "join",
    p: {},
  });
});
