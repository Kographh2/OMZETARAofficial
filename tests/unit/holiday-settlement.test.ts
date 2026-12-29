vi.mock("@/lib/points",()=>({deviceHash:async()=>null}));
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  settlementCalendar,
  publicPaymentRestriction,
} from "@/lib/holiday-settlement";
import { submitPublicOrder } from "@/lib/orders/public-order";

const { rpc, prepare,va } = vi.hoisted(() => ({ rpc: vi.fn(), prepare: vi.fn(),va:vi.fn() }));
vi.mock("@/lib/payments/billing",async importOriginal=>({...await importOriginal<typeof import("@/lib/payments/billing")>(),checkout:va}))
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
vi.mock("@/lib/storefront", () => ({
  getPublicStore: async () => ({
    status: "ok",
    store: {
      tenant: { id: "store" },
      orderingOpen: true,
      qrisAvailable:true,
      vaAvailable:true,
      settings: { cash_orders_enabled: true },
    },
  }),
}));
vi.mock("@/lib/payments", () => ({
  getPaymentAvailability: () => ({ enabled: true }),
}));
vi.mock("@/lib/payments/qris", () => ({
  prepareQrisPayment: prepare,
  prepareCashPayment: vi.fn(),
  logBinderPayFailure: vi.fn(),
}));
const submit = (paymentMethod: string) =>
  submitPublicOrder({
    slug: "kedai",
    payload: {
      paymentMethod,
      orderType: "takeaway",
      customerName: "Uji",
      idempotencyKey: "d7690309-d6d2-40b6-9a66-99a349d317bc",
      items: [
        { productId: "dde9211b-3333-4422-a9c4-7162208b933e", quantity: 1 },
      ],
    },
  });
describe("Jadwal settlement WIB", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });
  it.each([
    ["2026-12-22T16:59:59Z", false],
    ["2026-12-22T17:00:00Z", true],
    ["2026-12-27T16:59:59Z", true],
    ["2026-12-27T17:00:00Z", false],
    ["2026-12-30T16:59:59Z", false],
    ["2026-12-30T17:00:00Z", true],
    ["2027-01-03T16:59:59Z", true],
    ["2027-01-03T17:00:00Z", false],
    ["2027-12-23T00:00:00Z", true],
    ["2028-01-03T00:00:00Z", true],
  ] as const)("%s", (instant, paused) => {
    const now = new Date(instant);
    expect(settlementCalendar(now).paused).toBe(paused);
    expect(Boolean(publicPaymentRestriction("qris", now))).toBe(paused);
    expect(publicPaymentRestriction("cash", now)).toBeNull();
    expect(Boolean(publicPaymentRestriction("counter_qris", now))).toBe(
      !paused,
    );
  });
  it("memisahkan pengumuman dari perkiraan tahunan", () => {
    const known = settlementCalendar(new Date("2027-01-02"));
    expect(known.confirmed).toBe(true);
    expect(known.rows.map((r) => [r.qris, r.retail])).toEqual([
      ["28 Des 2026", "29 Des 2026"],
      ["4 Jan 2027", "5 Jan 2027"],
    ]);
    expect(settlementCalendar(new Date("2028-01-02")).confirmed).toBe(false);
    expect(settlementCalendar(new Date("2027-01-06")).visible).toBe(false);
  });
  it("mempertahankan VA pilihan pelanggan tanpa menerbitkan QRIS",async()=>{
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-25"))
    rpc.mockResolvedValueOnce({data:{order_id:"o",total_idr:25000,paid:false}})
    expect(await submit("BRI")).toMatchObject({ok:true,va:true})
    expect(va).toHaveBeenCalledWith(expect.anything(),"store",null,null,"o","BRI",25000)
    expect(prepare).not.toHaveBeenCalled()
  })
  it("menolak QRIS online sebelum order ditulis", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25"));
    expect(await submit("qris")).toMatchObject({
      ok: false,
      error: expect.stringContaining("dijeda"),
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });
  it("menunda pembuatan QRIS sampai kasir memproses pesanan", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02"));
    rpc.mockResolvedValueOnce({ data: { order_id: "o", paid: false } });
    expect(await submit("counter_qris")).toMatchObject({
      ok: true,
      counterQris: true,
      order: { paid: false },
    });
    expect(rpc).toHaveBeenCalledWith(
      "customer_checkout",expect.objectContaining({p_counter:true,p_device:null}),
    );
    expect(prepare).not.toHaveBeenCalled();
  });
  it("mengaktifkan QRIS online kembali di antara dua periode", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28"));
    rpc.mockResolvedValueOnce({
      data: { order_id: "o", paid: false, total_idr: 1000 },
    });
    expect(await submit("qris")).toMatchObject({ ok: true });
    expect(prepare).toHaveBeenCalledOnce();
  });
});
