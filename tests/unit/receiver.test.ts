import { expect, it, vi } from "vitest";
import { readStatic } from "../../src/lib/receiver-qr";
import { merchantAccess } from "../../apps/api/src/lib/billing";
import * as provider from "../../apps/api/src/lib/binderpay";
it("membaca TLV QRIS statis dan menolak data rusak", () => {
  const sample =
    "00020101021151180014ID.CO.QRIS.WWW53033605802ID5904DEMO6004KOTA63049213";
  expect(readStatic(sample)).toBe("DEMO");
  expect(() => readStatic(sample.replace("DEMO", "OTHER"))).toThrow();
  expect(() => readStatic("https://example.org")).toThrow();
});
it("jalur personal hanya menggantikan QRIS kasir cabang", async () => {
  const cfg: provider.BinderPayConfig = {
    partnerId: "owner",
    baseUrl: "https://api-sandbox.binderpay.id",
    channelId: "QRIS",
    privateKey: "test",
    publicKey: "test",
    environment: "sandbox",
  };
  const spy = vi.spyOn(provider, "getBinderPayConfig").mockReturnValue(cfg);
  try {
    const id = "ab190def-1789-485a-ac4e-29a5db058cd7";
    const data = {
      main: true,
      qris: true,
      va: true,
      personal_partner: "merchant",
      personal_secret: "-----BEGIN PRIVATE KEY-----",
    };
    const db = {
      rpc: async () => ({ data }),
      from: () => ({
        select: () => ({
          single: async () => ({ data: { qris: false, va: false } }),
        }),
      }),
    } as unknown as Parameters<typeof merchantAccess>[0];
    expect(await merchantAccess(db, id, id, true)).toMatchObject({
      personal: true,
      qrConfig: { partnerId: "merchant" },
      config: { partnerId: "owner" },
    });
    expect(await merchantAccess(db, id, null, true)).toMatchObject({
      personal: false,
      qrConfig: { partnerId: "owner" },
    });
    data.personal_partner = "owner";
    expect(await merchantAccess(db, id, id, true)).toBeNull();
  } finally {
    spy.mockRestore();
  }
});
