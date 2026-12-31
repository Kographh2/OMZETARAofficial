import { expect, it, vi } from "vitest";
import { changeShop } from "../../src/omzeshop/actions";
const { rpc, actor } = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: "ok", error: null })),
  actor: vi.fn(async (staff: boolean) => (staff ? "staff" : "shopper")),
}));
vi.mock("../../src/omzeshop/server", () => ({ actor }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
const id = "ab190def-1789-485a-ac4e-29a5db058cd7";
it("kurir lokal tidak membutuhkan input resi", async () => {
  expect(await changeShop({ op: "ship", id })).toEqual({ id: "ok" });
  expect(rpc).toHaveBeenLastCalledWith("shop_run_v1", {
    a: "shopper",
    op: "ship",
    p: { op: "ship", id, tracking: "" },
  });
});
it("persetujuan menggunakan identitas platform", async () => {
  await changeShop({ op: "approve", id, enabled: true, a: "buyer" });
  expect(actor).toHaveBeenLastCalledWith(true);
  expect(rpc).toHaveBeenLastCalledWith("shop_run_v1", {
    a: "staff",
    op: "approve",
    p: { op: "approve", id, enabled: true },
  });
});
it("menolak permintaan pembayaran dari data harga saja", async () => {
  const r = await changeShop({
    op: "buy",
    id,
    key: id,
    expected: 1,
    items: [],
    carrier: "JNE",
  });
  expect(r.error).toBeTruthy();
});
