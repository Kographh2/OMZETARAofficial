import { expect, it, vi } from "vitest";
import { saveMerchant } from "@/lib/merchant-action";
const rpc = vi.hoisted(() => vi.fn().mockResolvedValue({ error: null }));
vi.mock("@/lib/auth", () => ({
  requireSuperAdmin: async () => {
    throw Error("forbidden");
  },
}));
vi.mock("@/lib/tenant", () => ({
  requireTenantAdmin: async () => ({
    tenant: { id: "my", slug: "shop" },
    user: { id: "user" },
    access: { canWrite: true },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { id: "my" } }) }),
      }),
    }),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Error(url);
  },
}));
function save(mode: string, slug: string) {
  const f = new FormData();
  f.set("mode", mode);
  f.set("slug", slug);
  f.set("va", "on");
  return saveMerchant(f);
}
it("menolak toko lain dan pemberian izin oleh admin toko", async () => {
  await expect(save("store", "another")).rejects.toThrow("denied");
  await expect(save("grant", "shop")).rejects.toThrow("forbidden");
  expect(rpc).not.toHaveBeenCalled();
});
it("menyimpan VA saja untuk web toko sendiri", async () => {
  await expect(save("store", "shop")).rejects.toThrow("result=ok");
  expect(rpc).toHaveBeenCalledWith(
    "save_channels",
    expect.objectContaining({ a: "user", t: "my", b: null, q: false, v: true }),
  );
});
