export type PaymentProviderId = "binderpay";

export interface PaymentIntentInput {
  tenantId: string;
  orderId: string;
  providerReference: string;
  amountIdr: number;
  method: "qris";
  idempotencyKey: string;
}

export interface PaymentIntentResult {
  provider: PaymentProviderId;
  providerReference: string;
  status: "awaiting_customer";
  qrContent: string;
  qrUrl: string | null;
  expiresAt: Date;
  providerAmountIdr: number;
  feeAmountIdr: number;
  contractId: string | null;
}

export interface ProviderWebhookResult {
  providerEventId: string;
  providerReference: string;
  status: "paid" | "failed" | "expired" | "cancelled" | "processing" | "refunded";
  amountIdr: number;
  metadata: Record<string, unknown>;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  label: string;
  isSandbox: false;
  createIntent(input: PaymentIntentInput): Promise<PaymentIntentResult>;
  verifyWebhookSignature(
    rawBody: string,
    signature: string | null,
    timestamp: string | null,
  ): boolean;
  parseWebhook(rawBody: string, providerEventId: string): ProviderWebhookResult;
}
