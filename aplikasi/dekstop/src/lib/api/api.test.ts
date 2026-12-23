import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api.payCash", () => {
  it("posts the cash settlement with the payment idempotency key", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: { id: "order-1", paid_at: "2026-01-01T00:00:00Z" } }), {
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