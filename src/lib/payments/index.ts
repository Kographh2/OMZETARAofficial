import {
  BINDERPAY_PROVIDER_ID,
  createBinderPayQris,
  getBinderPayConfig,
  getBinderPayConfigStatus,
  isBinderPayConfigured,
  parseBinderPayWebhook,
  verifyBinderPaySignature,
} from "./binderpay";
import type { PaymentProvider } from "./types";

export {
  BINDERPAY_CALLBACK_PATH,
  BINDERPAY_PROVIDER_ID,
  BinderPayError,
  createBinderPayQris,
  createBinderPayReference,
  formatJakartaIso,
  getBinderPayConfig,
  getBinderPayConfigStatus,
  isBinderPayConfigured,
  parseBinderPayWebhook,
  shouldIgnoreProviderStatusUpdate,
  verifyBinderPaySignature,
} from "./binderpay";

export const binderpayProvider: PaymentProvider = {
  id: BINDERPAY_PROVIDER_ID,
  label: "BinderPay QRIS",
  isSandbox: false,
  createIntent(input) {
    return createBinderPayQris(input);
  },
  verifyWebhookSignature(rawBody, signature, timestamp) {
    return verifyBinderPaySignature(rawBody, signature, timestamp);
  },
  parseWebhook(rawBody, providerEventId) {
    return parseBinderPayWebhook(rawBody, providerEventId);
  },
};

export function getActivePaymentProvider(): PaymentProvider | null {
  return getBinderPayConfig() ? binderpayProvider : null;
}

export function getPaymentAvailability(): {
  enabled: boolean;
  label: string;
  notice: string;
} {
  if (isBinderPayConfigured()) {
    return {
      enabled: true,
      label: "BinderPay QRIS",
      notice: "QRIS diproses oleh BinderPay. Status lunas hanya setelah pembayaran terverifikasi.",
    };
  }
  return {
    enabled: false,
    label: "QRIS belum aktif",
    notice:
      "QRIS belum aktif. Pembayaran tunai tetap dapat digunakan bila lokasi toko sudah terdeteksi.",
  };
}
