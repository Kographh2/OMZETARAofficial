import { generateKeyPairSync } from "node:crypto";
import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/payments/webhook/binderpay/route";
import {
  buildBinderPayStringToSign,
  signBinderPayString,
} from "@/lib/payments/binderpay";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
it("routes signed retail store bills separately from personal deposits", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  vi.stubEnv("BINDERPAY_PRIVATE_KEY", privateKey);
  vi.stubEnv("BINDERPAY_PUBLIC_KEY", publicKey);
  vi.stubEnv("BINDERPAY_PARTNER_ID", "platform-test");
  vi.stubEnv("BINDERPAY_ENV", "production");
  vi.stubEnv("BINDERPAY_BASE_URL", "https://api.binderpay.id");
  const id = "9a28c418-5105-44f2-ae0d-055223dbea87";
  async function send(prefix: string, partner: string, signed = true) {
    const ts = new Date().toISOString();
    const body = JSON.stringify({
      trxId: prefix + id,
      virtualAccountNo: "12345",
      paidAmount: { currency: "IDR", value: "31050.00" },
      additionalInfo: { channel: "ALFAMART", contractId: "C1" },
    });
    const signature = signBinderPayString(
      buildBinderPayStringToSign("POST", "/v1.0/transfer-va/payment", body, ts),
    );
    return POST(
      new Request("https://localhost/api/payments/webhook/binderpay", {
        method: "POST",
        body,
        headers: {
          "x-partner-id": partner,
          "x-timestamp": ts,
          "x-external-id": "test-event",
          "x-signature": signed ? signature : "invalid",
        },
      }),
    );
  }
  try {
    expect((await send("OSR", "merchant", false)).status).toBe(401);
    expect((await send("OPR", "merchant")).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    rpc
      .mockResolvedValueOnce({ data: false })
      .mockResolvedValue({ data: true });
    expect((await send("OSR", "other")).status).toBe(409);
    expect((await send("OSR", "merchant")).status).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith(
      "shop_confirm_order",
      expect.objectContaining({
        reference: "OSR" + id,
        issuer: "merchant",
        received: 31050,
        code_in: "12345",
        contract_in: "C1",
      }),
    );
    expect((await send("OPR", "platform-test")).status).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith(
      "omzepay_confirm",
      expect.objectContaining({ i: id, issuer: "platform-test" }),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
