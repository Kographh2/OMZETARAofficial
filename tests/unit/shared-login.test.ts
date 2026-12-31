import { it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { recoveryTarget, storeOrigin } from "../../src/lib/auth-origin";
import { POST } from "../../src/app/auth/google/route";
import { GET } from "../../src/app/auth/callback/route";
import { authAction } from "../../src/omzeshop/actions";
const { auth, rpc, member, admin } = vi.hoisted(() => ({
  auth: {
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signInWithOAuth: vi.fn(),
    exchangeCodeForSession: vi.fn(),
    signOut: vi.fn(),
  },
  rpc: vi.fn(),
  member: vi.fn(),
  admin: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getPlatformAdmin: admin }));
vi.mock("@/lib/config", () => ({ isSupabaseConfigured: () => true }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "store.omzetara.biz.id" }),
  cookies: async () => ({ set: vi.fn() }),
}));
vi.mock("../../src/omzeshop/server", () => ({
  shopAuth: async () => ({ auth }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
  createServerSupabase: async () => {
    const q = {
      select: () => q,
      eq: () => q,
      limit: () => q,
      maybeSingle: member,
    };
    return { auth, from: () => q };
  },
}));
const host = "pos.omzetara.biz.id",
  origin = "https://" + host,
  store = new URL(storeOrigin).host;
it("returns a fallback code to the originating, allowlisted domain only", () => {
  const p = new URLSearchParams("code=test&other=ignore");
  expect(recoveryTarget(host, "/", p, store)?.href).toBe(
    storeOrigin + "/auth/callback?code=test",
  );
  expect(recoveryTarget(store, "/auth/callback", p, store)).toBeNull();
  expect(recoveryTarget(host, "/", p, "unknown.test")).toBeNull();
  expect(recoveryTarget(host, "/", p, undefined)).toBeNull();
  expect(
    recoveryTarget(
      host,
      "/auth/callback",
      new URLSearchParams("code=test&next=/onboarding"),
      store,
    ),
  ).toBeNull();
});
it("uses a host-specific Google callback and routes POS members by membership", async () => {
  auth.signInWithOAuth.mockResolvedValue({
    data: { url: "https://example.org" },
  });
  const response = await POST(
    new NextRequest(origin + "/auth/google", {
      method: "POST",
      headers: { host, origin },
    }),
  );
  expect(response.status).toBe(200);
  expect(auth.signInWithOAuth.mock.calls[0][0].options.redirectTo).toBe(
    origin + "/auth/callback",
  );
  const cb = () =>
    GET(
      new NextRequest(origin + "/auth/callback?code=abc", {
        headers: { host, cookie: "pos-google=1" },
      }),
    );
  auth.exchangeCodeForSession.mockResolvedValue({
    data: { user: { id: "existing" } },
  });
  member
    .mockResolvedValueOnce({ data: { id: "member" } })
    .mockResolvedValueOnce({ data: null });
  expect((await cb()).headers.get("location")).toBe(origin + "/dashboard");
  expect((await cb()).headers.get("location")).toBe(origin + "/onboarding");
  admin.mockResolvedValueOnce({ user_id: "existing" });
  expect((await cb()).headers.get("location")).toBe(origin + "/super-admin");
});
it("reuses a Supabase account and rejects old OTP modes", async () => {
  auth.signInWithPassword.mockResolvedValue({
    data: { session: {}, user: { id: "same-id" } },
  });
  rpc
    .mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: {} });
  expect(
    await authAction("buyer@example.test", "sample-password", "login"),
  ).toEqual({});
  expect(rpc).toHaveBeenCalledWith("shop_run_v1", {
    a: "same-id",
    op: "join",
    p: {},
  });
  expect(auth.signUp).not.toHaveBeenCalled();
  expect(
    await authAction("buyer@example.test", "sample-password", "login"),
  ).toHaveProperty("error");
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(
    await authAction("buyer@example.test", "001234", "verify" as never),
  ).toHaveProperty("error");
});
it("checks password confirmation and supports email links without granting an unconfirmed session", async () => {
  expect(
    await authAction(
      "new@example.test",
      "sample-password",
      "register",
      "wrong",
    ),
  ).toHaveProperty("error");
  auth.signUp.mockResolvedValueOnce({
    data: { session: null, user: { id: "new" } },
  });
  expect(
    await authAction(
      "new@example.test",
      "sample-password",
      "register",
      "sample-password",
    ),
  ).toHaveProperty("message");
  expect(auth.signUp.mock.calls[0][0].options.emailRedirectTo).toBe(
    storeOrigin + "/auth/callback",
  );
});
