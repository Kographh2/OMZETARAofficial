import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("order contract", () => {
  it("reads the nested order and receipt columns", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({success:true,data:{
      order:{id:"o1",total_idr:100,service_charge_idr:0},
      items:[{product_name_snapshot:"Tea",line_total_idr:100}],payments:[]
    }}))));
    const order = await api.order("o1","token","t1");
    expect(order.total_idr).toBe(100);
    expect(order.items?.[0]).toMatchObject({product_name:"Tea",total_idr:100});
  });
  it("refuses an unconfirmed cash response",async()=>{
    vi.stubGlobal("fetch", vi.fn(async()=>new Response(JSON.stringify({success:true,data:{
      order:{id:"o1",total_idr:100,paid_at:null}
    }}))));
    await expect(api.payCash("o1",{idempotencyKey:"cash-key",cashReceivedIdr:100},"token","t1")).rejects.toMatchObject({code:"PAYMENT_PENDING"});
  });
});

describe("api.payCash", () => {
  it("posts the cash settlement with the payment idempotency key", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: { order: {id: "order-1", total_idr:25000, paid_at: "2026-01-01T00:00:00Z"}, items:[], payments:[] } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const order = await api.payCash(
      "order-1",
      { idempotencyKey: "pay-key-1", cashReceivedIdr: 30000 },
      "access-token",
      "tenant-1",
    );

    expect(order.id).toBe("order-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = call;
    expect(url).toContain("/v1/orders/order-1/pay-cash");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer access-token",
      "X-Tenant-Id": "tenant-1",
      "Idempotency-Key": "pay-key-1",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      idempotency_key: "pay-key-1",
      cash_received_idr: 30000,
    });
  });
});