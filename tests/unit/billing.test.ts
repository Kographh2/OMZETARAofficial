import { describe, expect, it, vi, afterEach } from "vitest";
import * as provider from "../../apps/api/src/lib/binderpay";
import {
  banks,
  channels,
  money,
  vaResult,
  billingConfig,
  merchantAccess,
} from "../../apps/api/src/lib/billing";
describe("Metode pembayaran OMZETARA", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it("membaca izin terpisah dan tidak memilih akun utama tanpa izin", async () => {
    const id = "ab190def-1789-485a-ac4e-29a5db058cd7";
    const cfg: provider.BinderPayConfig = {
      partnerId: "owner",
      baseUrl: "https://api-sandbox.binderpay.id",
      channelId: "QRIS",
      privateKey: "test",
      publicKey: "test",
      environment: "sandbox",
    };
    vi.spyOn(provider, "getBinderPayConfig").mockReturnValue(cfg);
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: { main: true, qris: false, va: true } })
      .mockResolvedValueOnce({ data: null })
      .mockResolvedValueOnce({
        data: { main: false, partner: "other", va: true },
      });
    const db = { rpc,from:()=>({select:()=>({single:async()=>({data:{qris:false,va:false}})})}) } as unknown as Parameters<typeof merchantAccess>[0];
    expect(billingConfig()).toBe(cfg);
    expect(await merchantAccess(db, id, null, true)).toMatchObject({
      config: cfg,
      qris: false,
      va: true,
    });
    expect(await merchantAccess(db, id)).toBeNull();
    expect(await merchantAccess(db, id, null, true)).toBeNull();
  });
  it.each([[true,false],[false,true],[true,true]])("menjeda QRIS %s dan VA %s secara terpisah",async(qris,va)=>{
    vi.spyOn(provider,"getBinderPayConfig").mockReturnValue({partnerId:"owner",baseUrl:"https://api-sandbox.binderpay.id",channelId:"QRIS",privateKey:"test",publicKey:"test",environment:"sandbox"})
    const db={rpc:async()=>({data:{main:true,va:true,qris:true}}),from:()=>({select:()=>({single:async()=>({data:{qris,va,retail:false}})})})} as unknown as Parameters<typeof merchantAccess>[0]
    expect(await merchantAccess(db,"ab190def-1789-485a-ac4e-29a5db058cd7")).toMatchObject({qris:!qris,va:!va})
  })
  it.each(["ALFAMART", "INDOMARET"])(
    "menyediakan %s hanya untuk lisensi",
    (name) => {
      expect(channels.safeParse(name).success).toBe(true);
      expect(banks.safeParse(name).success).toBe(false);
    },
  );
  it.each(["BCA", "FASTPAY", "CIMB", "MUAMALAT", "SINARMAS"])(
    "menolak kanal nonaktif %s",
    (name) => {
      expect(channels.safeParse(name).success).toBe(false);
    },
  );
  it("menerima nominal rupiah utuh", () => {
    expect(money.parse({ currency: "IDR", value: "15300.00" }).value).toBe(
      15300,
    );
    for (const value of ["15.3", "-1", "1e4", "0.01"])
      expect(money.safeParse({ currency: "IDR", value }).success).toBe(false);
    expect(money.safeParse({ currency: "USD", value: "15300" }).success).toBe(
      false,
    );
  });
  it("mengharuskan kontrak dan referensi dari penyedia", () => {
    expect(
      vaResult.safeParse({
        responseCode: "2002700",
        virtualAccountData: { virtualAccountNo: "12345" },
      }).success,
    ).toBe(false);
  });
});
