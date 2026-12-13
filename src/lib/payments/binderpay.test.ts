import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BinderPayError,
  buildBinderPayStringToSign,
  createBinderPayQris,
  formatJakartaIso,
  parseBinderPayWebhook,
  shouldIgnoreProviderStatusUpdate,
  signBinderPayString,
  verifyBinderPayString,
  type BinderPayConfig,
} from "./binderpay";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
});

const config: BinderPayConfig = {
  baseUrl: "https://api-sandbox.binderpay.id",
  partnerId: "partner",
  channelId: "QRIS",
  privateKey,
  publicKey,
  environment: "sandbox",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function callback(status: string, amount = "15000.00") {
  return JSON.stringify({
    originalPartnerReferenceNo: "OMZ-ORDER-1",
    originalReferenceNo: "BINDER-1",
    latestTransactionStatus: status,
    transactionStatusDesc: "test",
    paidAmount: { value: amount, currency: "IDR" },
  });
}

describe("createBinderPayQris request", () => {
  it("rejects amounts below the documented minimum before calling BinderPay", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createBinderPayQris(
        {
          tenantId: "tenant",
          orderId: "order",
          providerReference: "OMZ-TEST",
          amountIdr: 50,
          method: "qris",
          idempotencyKey: "order:order:qris",
        },
        config,
      ),
    ).rejects.toMatchObject({
      code: "INVALID_AMOUNT",
      message: "Nominal QRIS minimal Rp100.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the documented QRIS body without an undocumented merchantId", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          responseCode: "2004700",
          responseMessage: "Success",
          partnerReferenceNo: "OMZ-TEST",
          qrContent: "000201010212...",
          amount: { value: "50550.00", currency: "IDR" },
          feeAmount: { value: "550.00", currency: "IDR" },
          validityPeriod: "2026-12-13T00:00:00+07:00",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createBinderPayQris(
      {
        tenantId: "tenant",
        orderId: "order",
        providerReference: "OMZ-TEST",
        amountIdr: 50_000,
        method: "qris",
        idempotencyKey: "order:order:qris",
      },
      config,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api-sandbox.binderpay.id/v1.0/qr/qr-mpm-generate");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toEqual({
      partnerReferenceNo: "OMZ-TEST",
      amount: { value: "50000.00", currency: "IDR" },
      validityPeriod: expect.any(String),
      additionalInfo: { isStatic: false },
    });
    expect(body).not.toHaveProperty("merchantId");
    expect(result.qrContent).toBe("000201010212...");
    expect(result.providerAmountIdr).toBe(50_550);
  });

  it("surfaces provider HTTP errors with code, message and status", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          responseCode: "4002701",
          responseMessage: "Invalid field format merchantId",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createBinderPayQris(
        {
          tenantId: "tenant",
          orderId: "order",
          providerReference: "OMZ-TEST",
          amountIdr: 50_000,
          method: "qris",
          idempotencyKey: "order:order:qris",
        },
        config,
      ),
    ).rejects.toMatchObject({
      code: "BINDERPAY_HTTP_ERROR",
      status: 400,
      providerCode: "4002701",
      providerMessage: "Invalid field format merchantId",
    });
  });

  it("surfaces a 200 HTTP response with a provider error code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          responseCode: "4002701",
          responseMessage: "Invalid field format merchantId",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createBinderPayQris(
        {
          tenantId: "tenant",
          orderId: "order",
          providerReference: "OMZ-TEST",
          amountIdr: 50_000,
          method: "qris",
          idempotencyKey: "order:order:qris",
        },
        config,
      ),
    ).rejects.toMatchObject({
      code: "BINDERPAY_PROVIDER_REJECTED",
      providerCode: "4002701",
      providerMessage: "Invalid field format merchantId",
    });
  });

  it("surfaces a successful HTTP response that is missing QR data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          responseCode: "2004700",
          responseMessage: "Success",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createBinderPayQris(
        {
          tenantId: "tenant",
          orderId: "order",
          providerReference: "OMZ-TEST",
          amountIdr: 50_000,
          method: "qris",
          idempotencyKey: "order:order:qris",
        },
        config,
      ),
    ).rejects.toMatchObject({
      code: "BINDERPAY_QR_MISSING",
      providerCode: "2004700",
    });
  });
});

describe("BinderPay signatures", () => {
  it("builds the documented canonical string", () => {
    expect(buildBinderPayStringToSign("post", "/path", "{}", "2026-01-01T00:00:00+07:00")).toMatch(
      /^POST:\/path:[a-f0-9]{64}:2026-01-01T00:00:00\+07:00$/,
    );
  });

  it("signs and verifies with an RSA key pair", () => {
    const stringToSign = buildBinderPayStringToSign("POST", "/path", "{}", "2026-01-01T00:00:00+07:00");
    const signature = signBinderPayString(stringToSign, config);
    expect(verifyBinderPayString(stringToSign, signature, config)).toBe(true);
    expect(verifyBinderPayString(`${stringToSign}?`, signature, config)).toBe(false);
  });

  it("formats Jakarta timestamps with a +07:00 offset", () => {
    expect(formatJakartaIso(new Date("2026-06-15T00:00:00.000Z"))).toBe("2026-06-15T07:00:00+07:00");
  });
});

describe("parseBinderPayWebhook", () => {
  it.each([
    ["00", "paid"],
    ["PAID", "paid"],
    ["01", "processing"],
    ["PROCESSING", "processing"],
    ["04", "refunded"],
    ["05", "cancelled"],
    ["06", "failed"],
    ["07", "expired"],
  ])("maps status %s to %s", (status, expected) => {
    const result = parseBinderPayWebhook(callback(status), `event-${status}`);
    expect(result.status).toBe(expected);
    expect(result.providerReference).toBe("OMZ-ORDER-1");
    expect(result.providerEventId).toBe(`event-${status}`);
  });

  it("parses paid amount and metadata", () => {
    const result = parseBinderPayWebhook(callback("00", "15000.00"), "event-1");
    expect(result.amountIdr).toBe(15000);
    expect(result.metadata).toMatchObject({
      source: "binderpay_webhook",
      provider_reference: "BINDER-1",
      transaction_status: "00",
      paid_amount_idr: 15000,
    });
  });

  it("falls back to totalAmount or amount", () => {
    const body = JSON.stringify({
      originalPartnerReferenceNo: "OMZ-ORDER-1",
      latestTransactionStatus: "00",
      totalAmount: { value: 12000, currency: "IDR" },
    });
    expect(parseBinderPayWebhook(body, "event-2").amountIdr).toBe(12000);
  });

  it("rejects missing reference, unknown status, and paid without amount", () => {
    expect(() => parseBinderPayWebhook(JSON.stringify({ latestTransactionStatus: "00" }), "e")).toThrow(
      BinderPayError,
    );
    expect(() =>
      parseBinderPayWebhook(JSON.stringify({ originalPartnerReferenceNo: "x", latestTransactionStatus: "99" }), "e"),
    ).toThrow(BinderPayError);
    expect(() => parseBinderPayWebhook(callback("00", "0"), "e")).toThrow(BinderPayError);
  });
});

describe("provider status transitions", () => {
  it("applies forward transitions from created and awaiting_customer", () => {
    expect(shouldIgnoreProviderStatusUpdate("created", "processing")).toBe(false);
    expect(shouldIgnoreProviderStatusUpdate("awaiting_customer", "processing")).toBe(false);
    expect(shouldIgnoreProviderStatusUpdate("awaiting_customer", "expired")).toBe(false);
    expect(shouldIgnoreProviderStatusUpdate("awaiting_customer", "cancelled")).toBe(false);
    expect(shouldIgnoreProviderStatusUpdate("awaiting_customer", "failed")).toBe(false);
  });

  it("refuses stale updates after terminal failures", () => {
    for (const terminal of ["expired", "cancelled", "failed"]) {
      expect(shouldIgnoreProviderStatusUpdate(terminal, "processing")).toBe(true);
      expect(shouldIgnoreProviderStatusUpdate(terminal, "expired")).toBe(true);
      expect(shouldIgnoreProviderStatusUpdate(terminal, "refunded")).toBe(true);
    }
  });

  it("only allows refunds after payment and never overrides a refund", () => {
    expect(shouldIgnoreProviderStatusUpdate("awaiting_customer", "refunded")).toBe(true);
    expect(shouldIgnoreProviderStatusUpdate("paid", "refunded")).toBe(false);
    expect(shouldIgnoreProviderStatusUpdate("refunded", "paid")).toBe(true);
    expect(shouldIgnoreProviderStatusUpdate("refunded", "processing")).toBe(true);
  });
});
