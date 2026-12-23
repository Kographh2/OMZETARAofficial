import { generateKeyPairSync } from "node:crypto";
import { expect, it, vi } from "vitest";
import { FakeSupabase } from "../../apps/api/test/support/fake-supabase";
import { POST } from "@/app/api/payments/webhook/binderpay/route";
import {
  buildBinderPayStringToSign,
  sha256Hex,
  signBinderPayString,
} from "@/lib/payments/binderpay";
const admin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: admin }));

it("accepts a verified app payment after the branch was switched off, never for another merchant", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  vi.stubEnv("BINDERPAY_PRIVATE_KEY", privateKey);
  vi.stubEnv("BINDERPAY_PUBLIC_KEY", publicKey);
  vi.stubEnv("BINDERPAY_PARTNER_ID", "platform-test");
  vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID", "");
  vi.stubEnv("BINDERPAY_ENV", "production");
  try {
    const metadata = {
      desktop_qris: true,
      environment: "production",
      app_tenant_id: "t",
      app_branch_id: "b",
      platform_partner: sha256Hex("wrong"),
      qris: { provider_amount_idr: 15000 },
    };
    const db = new FakeSupabase({
      orders: [{ id: "o", tenant_id: "t", total_idr: 15000, branch_id: "b" }],
      payments: [
        {
          id: "p",
          order_id: "o",
          tenant_id: "t",
          provider: "binderpay",
          provider_reference: "test-ref",
          amount_idr: 15000,
          payment_method: "qris",
          status: "awaiting_customer",
          metadata,
        },
      ],
      pos_branch_qris: [{ tenant_id: "t", branch_id: "b", enabled: false }],
    });
    admin.mockReturnValue(db);
    const settle = vi.spyOn(db, "rpc");
    const body = JSON.stringify({
      originalPartnerReferenceNo: "test-ref",
      latestTransactionStatus: "00",
      paidAmount: { value: "15000.00", currency: "IDR" },
    });
    const ts = new Date().toISOString();
    const signature = signBinderPayString(
      buildBinderPayStringToSign("POST", "/v1.0/qr/qr-mpm-notify", body, ts),
    );
    const notify = (id: string) =>
      POST(
        new Request("https://example.org/callback", {
          method: "POST",
          body,
          headers: {
            "x-partner-id": "platform-test",
            "x-external-id": id,
            "x-timestamp": ts,
            "x-signature": signature,
          },
        }),
      );
    await notify("wrong");
    expect(settle).not.toHaveBeenCalled();
    metadata.platform_partner = sha256Hex("platform-test");
    expect((await notify("correct")).status).toBe(200);
    expect(settle).toHaveBeenCalledWith(
      "settle_order_payment",
      expect.objectContaining({
        p_tenant_id: "t",
        p_order_id: "o",
        p_payment_id: "p",
      }),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
