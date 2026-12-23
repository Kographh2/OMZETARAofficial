import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiError } from "./client";

describe("apiRequest", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the Windows API bridge without repeating a request through fetch", async () => {
    const invoke = vi.fn().mockResolvedValue([403, JSON.stringify({
      success:false,error:{code:"INVALID_PIN",message:"Kode salah"}
    })]);
    vi.stubGlobal("window", {__TAURI_INTERNALS__:{invoke}});
    const fetchMock=vi.fn();
    vi.stubGlobal("fetch",fetchMock);
    await expect(apiRequest("/v1/installations/activate", {
      method:"POST", body:{platform:"desktop",pin:"12345678"}
    })).rejects.toMatchObject({code:"INVALID_PIN",status:403});
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("unwraps the success envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ success: true, data: { ok: 1 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(apiRequest<{ ok: number }>("/v1/health")).resolves.toEqual({ ok: 1 });
  });

  it("rejects HTML or non-JSON responses with a clear code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<!doctype html><h1>404</h1>", { status: 404 })),
    );

    await expect(apiRequest("/v1/nope")).rejects.toMatchObject({
      code: "API_NOT_JSON",
      status: 404,
    });
  });

  it("maps an API error envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ success: false, error: { code: "FORBIDDEN", message: "Tidak izinn." } }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    await expect(apiRequest("/v1/orders")).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Tidak izinn.",
      status: 403,
    });
  });

  it("sends tenant and idempotency headers", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/v1/orders", {
      method: "POST",
      body: { items: [] },
      token: "token-1",
      tenantId: "tenant-1",
      idempotencyKey: "key-1",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = call;
    expect(url).toContain("/v1/orders");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer token-1",
      "X-Tenant-Id": "tenant-1",
      "Idempotency-Key": "key-1",
    });
  });

  it("exposes ApiError type for callers", () => {
    const error = new ApiError("X", "message", 418);
    expect(error.code).toBe("X");
    expect(error.status).toBe(418);
  });
});