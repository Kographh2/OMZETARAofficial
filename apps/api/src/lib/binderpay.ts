// Shared by the Fastify API and server-only Next.js payment handlers.
import {
  createHash,
  createSign,
  createVerify,
  createPrivateKey,
  createPublicKey,
  randomUUID,
} from "node:crypto";
import type {
  PaymentIntentInput,
  PaymentIntentResult,
  ProviderWebhookResult,
} from "../../../../src/lib/payments/types";

export const BINDERPAY_PROVIDER_ID = "binderpay";
export const BINDERPAY_CHANNEL_ID = "QRIS";
export const BINDERPAY_CALLBACK_PATH = "/api/payments/webhook/binderpay";

const QRIS_GENERATE_PATH = "/v1.0/qr/qr-mpm-generate";
const QRIS_QUERY_PATH = "/v1.0/qr/qr-mpm-query";
const QRIS_CANCEL_PATH = "/v1.0/qr/qr-mpm-cancel";
const CALLBACK_SIGNATURE_PATH = "/v1.0/qr/qr-mpm-notify";
const SIGNATURE_TOLERANCE_MS = 5 * 60_000;
const DEFAULT_EXPIRY_MINUTES = 30;
const MIN_QRIS_AMOUNT_IDR = 100;

type BinderPayEnvironment = "sandbox" | "production";

export interface BinderPayConfig {
  baseUrl: string;
  partnerId: string;
  channelId: string;
  privateKey: string;
  publicKey: string;
  environment: BinderPayEnvironment;
}

export class BinderPayError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number | null = null,
    public readonly providerCode: string | null = null,
    public readonly providerMessage: string | null = null,
    public readonly durationMs: number | null = null,
    public readonly cause: unknown = undefined,
    public stage: string | null = null,
    public correlationId: string | null = null,
  ) {
    super(message);
    this.name = "BinderPayError";
  }
}

export function normalizePem(raw: string, kind: "PRIVATE" | "PUBLIC"): string {
  const value = raw.trim().replace(/\\n/g, "\n");
  if (value.includes("-----BEGIN")) return value;
  try {
    const decoded = Buffer.from(value, "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) return decoded;
  } catch {
    // fall through
  }
  throw new BinderPayError(
    "BINDERPAY_KEY_INVALID",
    `BINDERPAY_${kind}_KEY bukan PEM atau base64 PEM yang valid.`,
  );
}

function resolveEnvironment(): BinderPayEnvironment {
  const raw = (process.env.BINDERPAY_ENV || "sandbox").trim().toLowerCase();
  if (raw === "production") return "production";
  return "sandbox";
}

export function getBinderPayConfig(): BinderPayConfig | null {
  const partnerId = process.env.BINDERPAY_PARTNER_ID?.trim();
  const privateKeyRaw = process.env.BINDERPAY_PRIVATE_KEY?.trim();
  const publicKeyRaw = process.env.BINDERPAY_PUBLIC_KEY?.trim();
  if (!partnerId || !privateKeyRaw || !publicKeyRaw) return null;

  const environment = resolveEnvironment();
  const baseUrl = (
    process.env.BINDERPAY_BASE_URL?.trim() ||
    (environment === "sandbox" ? "https://api-sandbox.binderpay.id" : "https://api.binderpay.id")
  ).replace(/\/$/, "");

  try {
    const privateKey = normalizePem(privateKeyRaw, "PRIVATE");
    const publicKey = normalizePem(publicKeyRaw, "PUBLIC");
    createPrivateKey(privateKey);
    createPublicKey(publicKey);
    return {
      baseUrl,
      partnerId,
      channelId: process.env.BINDERPAY_CHANNEL_ID?.trim() || BINDERPAY_CHANNEL_ID,
      privateKey,
      publicKey,
      environment,
    };
  } catch {
    return null;
  }
}

export function isBinderPayConfigured(): boolean {
  return getBinderPayConfig() !== null;
}

export type BinderPayConfigStatus =
  | { configured: true; reason: "ok" }
  | { configured: false; reason: "missing" | "invalid_keys" };

export function getBinderPayConfigStatus(): BinderPayConfigStatus {
  const partnerId = process.env.BINDERPAY_PARTNER_ID?.trim();
  const privateKeyRaw = process.env.BINDERPAY_PRIVATE_KEY?.trim();
  const publicKeyRaw = process.env.BINDERPAY_PUBLIC_KEY?.trim();
  if (!partnerId || !privateKeyRaw || !publicKeyRaw) {
    return { configured: false, reason: "missing" };
  }
  return getBinderPayConfig()
    ? { configured: true, reason: "ok" }
    : { configured: false, reason: "invalid_keys" };
}

export function requireBinderPayConfig(): BinderPayConfig {
  const config = getBinderPayConfig();
  if (!config) {
    const hasPrivateKey = Boolean(process.env.BINDERPAY_PRIVATE_KEY?.trim());
    const hasPublicKey = Boolean(process.env.BINDERPAY_PUBLIC_KEY?.trim());
    if (hasPrivateKey && hasPublicKey) {
      throw new BinderPayError(
        "BINDERPAY_KEY_INVALID",
        "Kunci private/public BinderPay tidak valid. Periksa format PEM di environment.",
      );
    }
    throw new BinderPayError(
      "BINDERPAY_NOT_CONFIGURED",
      "BinderPay belum dikonfigurasi. Hubungi admin platform.",
    );
  }
  return config;
}

export function formatJakartaIso(date: Date): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60_000);
  return `${shifted.toISOString().slice(0, 19)}+07:00`;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function buildBinderPayStringToSign(
  method: string,
  path: string,
  rawBody: string,
  timestamp: string,
): string {
  return `${method.toUpperCase()}:${path}:${sha256Hex(rawBody)}:${timestamp}`;
}

export function signBinderPayString(stringToSign: string, config = requireBinderPayConfig()): string {
  const signer = createSign("RSA-SHA256");
  signer.update(stringToSign, "utf8");
  signer.end();
  return signer.sign(config.privateKey, "base64");
}

export function verifyBinderPayString(
  stringToSign: string,
  signature: string,
  config = requireBinderPayConfig(),
): boolean {
  try {
    const verifier = createVerify("RSA-SHA256");
    verifier.update(stringToSign, "utf8");
    verifier.end();
    return verifier.verify(config.publicKey, signature, "base64");
  } catch {
    return false;
  }
}

export function verifyBinderPaySignature(
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
  config = getBinderPayConfig(),
): boolean {
  if (!config || !signature || !timestamp) return false;
  const parsedTimestamp = Date.parse(timestamp);
  if (!Number.isFinite(parsedTimestamp)) return false;
  if (Math.abs(Date.now() - parsedTimestamp) > SIGNATURE_TOLERANCE_MS) return false;
  const stringToSign = buildBinderPayStringToSign(
    "POST",
    CALLBACK_SIGNATURE_PATH,
    rawBody,
    timestamp,
  );
  return verifyBinderPayString(stringToSign, signature.trim(), config);
}

interface BinderPayQrisResponse {
  responseCode?: unknown;
  responseMessage?: unknown;
  partnerReferenceNo?: unknown;
  qrContent?: unknown;
  qrUrl?: unknown;
  amount?: { value?: unknown; currency?: unknown } | null;
  feeAmount?: { value?: unknown; currency?: unknown } | null;
  validityPeriod?: unknown;
  additionalInfo?: {
    contractId?: unknown;
    expiredAt?: unknown;
    isStatic?: unknown;
  } | null;
}

function parseMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return null;
}

export async function binderPayRequest(
  path: string,
  body: Record<string, unknown>,
  config: BinderPayConfig,
  externalId:string=randomUUID(),
): Promise<BinderPayQrisResponse> {
  const rawBody = JSON.stringify(body);
  const timestamp = formatJakartaIso(new Date());

  const startedAt = Date.now();
  const signature = signBinderPayString(
    buildBinderPayStringToSign("POST", path, rawBody, timestamp),
    config,
  );

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-PARTNER-ID": config.partnerId,
        "X-EXTERNAL-ID": externalId,
        "CHANNEL-ID": config.channelId,
        "X-TIMESTAMP": timestamp,
        "X-SIGNATURE": signature,
      },
      body: rawBody,
      ...{cache: "no-store" as const},
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new BinderPayError(
      "BINDERPAY_NETWORK",
      "Tidak dapat menghubungi BinderPay.",
      null,
      null,
      null,
      Date.now() - startedAt,
    );
  }

  const text = await response.text().catch(() => {
    throw new BinderPayError(
      "BINDERPAY_NETWORK",
      "Respons BinderPay gagal dibaca.",
      response.status,
      null,
      null,
      Date.now() - startedAt,
    );
  });
  let data: BinderPayQrisResponse;
  try {
    data = text ? (JSON.parse(text) as BinderPayQrisResponse) : {};
  } catch {
    throw new BinderPayError(
      "BINDERPAY_BAD_RESPONSE",
      "Respons BinderPay tidak valid.",
      response.status,
      null,
      null,
      Date.now() - startedAt,
    );
  }

  if (!response.ok) {
    const message =
      typeof data.responseMessage === "string" && data.responseMessage.trim()
        ? data.responseMessage.trim()
        : "BinderPay menolak permintaan.";
    throw new BinderPayError(
      "BINDERPAY_HTTP_ERROR",
      message,
      response.status,
      typeof data.responseCode === "string" ? data.responseCode : null,
      typeof data.responseMessage === "string" ? data.responseMessage : null,
      Date.now() - startedAt,
    );
  }
  return data;
}

export async function createBinderPayQris(
  input: PaymentIntentInput,
  config = requireBinderPayConfig(),
): Promise<PaymentIntentResult> {
  if (
    !Number.isInteger(input.amountIdr) ||
    input.amountIdr < MIN_QRIS_AMOUNT_IDR
  ) {
    throw new BinderPayError(
      "INVALID_AMOUNT",
      `Nominal QRIS minimal Rp${MIN_QRIS_AMOUNT_IDR}.`,
    );
  }

  const startedAt = Date.now();
  const expiresAt = new Date(Date.now() + DEFAULT_EXPIRY_MINUTES * 60_000);
  const data = await binderPayRequest(
    QRIS_GENERATE_PATH,
    {
      partnerReferenceNo: input.providerReference,
      amount: { value: input.amountIdr.toFixed(2), currency: "IDR" },
      validityPeriod: formatJakartaIso(expiresAt),
      additionalInfo: { isStatic: false },
    },
    config,
  );

  const responseCode =
    typeof data.responseCode === "string" ? data.responseCode.trim() : "";
  const qrContent = typeof data.qrContent === "string" ? data.qrContent.trim() : "";
  const echoedReference =
    typeof data.partnerReferenceNo === "string" ? data.partnerReferenceNo.trim() : "";
  if (echoedReference && echoedReference !== input.providerReference) {
    throw new BinderPayError(
      "BINDERPAY_REFERENCE_MISMATCH",
      "partnerReferenceNo dari respons tidak sama dengan request.",
      200,
      responseCode || null,
      typeof data.responseMessage === "string" ? data.responseMessage : null,
      Date.now() - startedAt,
    );
  }
  if (responseCode && responseCode !== "2004700") {
    throw new BinderPayError(
      "BINDERPAY_PROVIDER_REJECTED",
      `BinderPay menolak permintaan QRIS (${responseCode}).`,
      200,
      responseCode,
      typeof data.responseMessage === "string" ? data.responseMessage : null,
      Date.now() - startedAt,
    );
  }
  if (!qrContent) {
    throw new BinderPayError(
      "BINDERPAY_QR_MISSING",
      typeof data.responseMessage === "string" ? data.responseMessage : "BinderPay tidak mengembalikan QRIS.",
      200,
      responseCode || null,
      typeof data.responseMessage === "string" ? data.responseMessage : null,
      Date.now() - startedAt,
    );
  }
  const qrUrl = typeof data.qrUrl === "string" && data.qrUrl.trim() ? data.qrUrl.trim() : null;
  const providerAmountIdr = parseMoney(data.amount?.value) ?? input.amountIdr;
  const feeAmountIdr = parseMoney(data.feeAmount?.value) ?? 0;
  if (providerAmountIdr < input.amountIdr) {
    throw new BinderPayError(
      "BINDERPAY_AMOUNT_MISMATCH",
      "Nominal QRIS dari BinderPay lebih kecil dari total pesanan.",
    );
  }

  const additionalInfo =
    data.additionalInfo && typeof data.additionalInfo === "object"
      ? data.additionalInfo
      : {};
  const contractId =
    typeof additionalInfo.contractId === "string" && additionalInfo.contractId.trim()
      ? additionalInfo.contractId.trim()
      : null;

  const additionalExpiredAt =
    typeof additionalInfo.expiredAt === "string" ? Date.parse(additionalInfo.expiredAt) : NaN;
  const rootValidity =
    typeof data.validityPeriod === "string" ? Date.parse(data.validityPeriod) : NaN;
  const expiryMillis = Number.isFinite(additionalExpiredAt)
    ? additionalExpiredAt
    : Number.isFinite(rootValidity)
      ? rootValidity
      : expiresAt.getTime();

  return {
    provider: BINDERPAY_PROVIDER_ID,
    providerReference: input.providerReference,
    status: "awaiting_customer",
    qrContent,
    qrUrl,
    expiresAt: new Date(expiryMillis),
    providerAmountIdr,
    feeAmountIdr,
    contractId,
  };
}

export async function createBinderPayReference(orderId: string): Promise<string> {
  const compactOrder = orderId.replace(/-/g, "").slice(0, 12).toUpperCase();
  const suffix = randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
  return `OMZ-${compactOrder}-${suffix}`;
}

export async function queryBinderPayQris(
  partnerReferenceNo: string,
  contractId: string,
  config = requireBinderPayConfig(),
): Promise<BinderPayQrisResponse> {
  if (!contractId.trim()) {
    throw new BinderPayError(
      "BINDERPAY_CONTRACT_MISSING",
      "contractId dari generate QRIS wajib dikirim untuk query.",
    );
  }
  return binderPayRequest(
    QRIS_QUERY_PATH,
    {
      originalPartnerReferenceNo: partnerReferenceNo,
      serviceCode: "47",
      additionalInfo: { contractId: contractId.trim() },
    },
    config,
  );
}

export async function cancelBinderPayQris(
  partnerReferenceNo: string,
  contractId: string,
  reason: string,
  config = requireBinderPayConfig(),
): Promise<BinderPayQrisResponse> {
  if (!contractId.trim()) {
    throw new BinderPayError(
      "BINDERPAY_CONTRACT_MISSING",
      "contractId dari generate QRIS wajib dikirim untuk cancel.",
    );
  }
  return binderPayRequest(
    QRIS_CANCEL_PATH,
    {
      originalPartnerReferenceNo: partnerReferenceNo,
      reason,
      additionalInfo: { contractId: contractId.trim() },
    },
    config,
  );
}

interface BinderPayCallbackPayload {
  originalReferenceNo?: unknown;
  originalPartnerReferenceNo?: unknown;
  latestTransactionStatus?: unknown;
  transactionStatusDesc?: unknown;
  paidAmount?: { value?: unknown; currency?: unknown } | null;
  amount?: { value?: unknown; currency?: unknown } | null;
  totalAmount?: { value?: unknown; currency?: unknown } | null;
}

function mapBinderPayStatus(value: unknown): ProviderWebhookResult["status"] | null {
  const raw = typeof value === "string" ? value.trim() : "";
  const normalized = raw.toUpperCase();
  if (raw === "00" || normalized === "PAID" || normalized === "SUCCESS" || normalized === "SUCCEEDED") {
    return "paid";
  }
  if (raw === "01" || raw === "02" || raw === "03" || normalized === "PENDING" || normalized === "PROCESSING") {
    return "processing";
  }
  if (raw === "07" || normalized === "EXPIRED") return "expired";
  if (raw === "05" || normalized === "CANCELLED" || normalized === "CANCELED") return "cancelled";
  if (raw === "04" || normalized === "REFUND" || normalized === "REFUNDED") return "refunded";
  if (raw === "06" || normalized === "FAILED" || normalized === "DENIED") return "failed";
  return null;
}

const TERMINAL_PAYMENT_STATUSES = new Set(["expired", "cancelled", "failed"]);

export function shouldIgnoreProviderStatusUpdate(
  currentStatus: string,
  nextStatus: ProviderWebhookResult["status"],
): boolean {
  if (currentStatus === "refunded") return true;
  if (currentStatus === "paid") return nextStatus !== "refunded";
  if (nextStatus === "refunded") return currentStatus !== "paid";
  return TERMINAL_PAYMENT_STATUSES.has(currentStatus);
}

export function parseBinderPayWebhook(
  rawBody: string,
  providerEventId: string,
): ProviderWebhookResult {
  let payload: BinderPayCallbackPayload;
  try {
    payload = JSON.parse(rawBody) as BinderPayCallbackPayload;
  } catch {
    throw new BinderPayError("BINDERPAY_BAD_PAYLOAD", "Payload webhook tidak valid.");
  }

  const providerReference =
    typeof payload.originalPartnerReferenceNo === "string"
      ? payload.originalPartnerReferenceNo.trim()
      : "";
  if (!providerReference) {
    throw new BinderPayError("BINDERPAY_REFERENCE_MISSING", "Referensi pesanan tidak ditemukan.");
  }

  const status = mapBinderPayStatus(payload.latestTransactionStatus);
  if (!status) {
    throw new BinderPayError("BINDERPAY_STATUS_UNKNOWN", "Status transaksi tidak dikenal.");
  }

  const amountIdr =
    parseMoney(payload.paidAmount?.value) ??
    parseMoney(payload.totalAmount?.value) ??
    parseMoney(payload.amount?.value) ??
    0;
  if (status === "paid" && amountIdr <= 0) {
    throw new BinderPayError("BINDERPAY_AMOUNT_MISSING", "Nominal pembayaran tidak ditemukan.");
  }

  return {
    providerEventId,
    providerReference,
    status,
    amountIdr,
    metadata: {
      source: "binderpay_webhook",
      provider_reference: typeof payload.originalReferenceNo === "string" ? payload.originalReferenceNo : null,
      transaction_status: payload.latestTransactionStatus ?? null,
      transaction_status_desc:
        typeof payload.transactionStatusDesc === "string" ? payload.transactionStatusDesc : null,
      paid_amount_idr: amountIdr || null,
    },
  };
}
