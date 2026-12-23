import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { setBranchQris, setPlatformBranchQris } from "@/lib/branch-qris";
import { randomUUID } from "node:crypto";

const { admin, platform, rpc } = vi.hoisted(() => ({
  admin: vi.fn(),
  platform: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireSuperAdmin: platform }));
vi.mock("@/lib/tenant", () => ({ requireTenantAdmin: admin }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const branchId = randomUUID(),
  tenantId = randomUUID();
beforeEach(() => {
  vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID", "");
  admin.mockResolvedValue({
    tenant: { id: tenantId },
    user: { id: "admin" },
    access: { canWrite: true },
  });
  platform.mockResolvedValue({ user: { id: "owner" } });
  rpc.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("derives the tenant from the authenticated admin and rejects scope overrides", async () => {
  expect(
    (await setBranchQris({ tenantId, branchId, enabled: true })).error,
  ).toBeTruthy();
  expect(
    (await setBranchQris({ branchId, enabled: true, platform: true })).error,
  ).toBeTruthy();
  expect(rpc).not.toHaveBeenCalled();
  await setBranchQris({ branchId, enabled: true });
  expect(rpc).toHaveBeenCalledWith("set_branch_app_qris", {
    p_tenant: tenantId,
    p_actor: "admin",
    p_branch: branchId,
    p_enabled: true,
    p_platform: false,
    p_bound: null,
  });
});
it("requires a writable license to enable QRIS", async () => {
  admin.mockResolvedValueOnce({
    tenant: { id: tenantId },
    user: { id: "admin" },
    access: { canWrite: false },
  });
  expect((await setBranchQris({ branchId, enabled: true })).error).toBeTruthy();
  expect(rpc).not.toHaveBeenCalled();
});
it("only the authenticated platform action may grant initial access", async () => {
  const input = { tenantId, branchId, enabled: true };
  platform.mockRejectedValueOnce(new Error("denied"));
  await expect(setPlatformBranchQris(input)).rejects.toThrow("denied");
  expect(rpc).not.toHaveBeenCalled();
  await setPlatformBranchQris(input);
  expect(rpc).toHaveBeenCalledWith(
    "set_branch_app_qris",
    expect.objectContaining({
      p_platform: true,
      p_actor: "owner",
      p_tenant: tenantId,
    }),
  );
});
