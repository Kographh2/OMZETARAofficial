import { describe, expect, it } from "vitest";
import { BinderPayError } from "./binderpay";
import { describeBinderPayFailure } from "./failure";

describe("BinderPay failure diagnostics", () => {
  it("keeps provider code, message, HTTP status and stage for BinderPayError", () => {
    const details = describeBinderPayFailure(
      new BinderPayError(
        "BINDERPAY_PROVIDER_REJECTED",
        "BinderPay menolak permintaan QRIS (4004701).",
        200,
        "4004701",
        "Invalid field format amount.value",
        420,
      ),
      "provider_request",
      "correlation-123",
    );

    expect(details).toMatchObject({
      code: "BINDERPAY_PROVIDER_REJECTED",
      stage: "provider_request",
      correlation_id: "correlation-123",
      provider_code: "4004701",
      provider_message: "Invalid field format amount.value",
      http_status: 200,
      duration_ms: 420,
    });
  });

  it("does not collapse non-BinderPay errors into a generic code", () => {
    const details = describeBinderPayFailure(
      new Error("socket hang up"),
      "provider_request",
      "correlation-456",
    );

    expect(details).toMatchObject({
      code: "BINDERPAY_UNEXPECTED",
      stage: "provider_request",
      correlation_id: "correlation-456",
      error_type: "Error",
      error_message: "socket hang up",
    });
    expect(typeof details.stack).toBe("string");
  });

  it("surfaces Supabase-style error codes and details", () => {
    const details = describeBinderPayFailure({
      code: "23505",
      message: "duplicate key value violates unique constraint",
      details: "Key (tenant_id, order_id, idempotency_key)=(...) already exists.",
      hint: null,
    });

    expect(details).toMatchObject({
      code: "BINDERPAY_UNEXPECTED",
      error_code: "23505",
      error_message: "duplicate key value violates unique constraint",
      error_details:
        "Key (tenant_id, order_id, idempotency_key)=(...) already exists.",
    });
  });
});