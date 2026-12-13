import { BinderPayError } from "./binderpay";

function safeJson(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.slice(0, 1000);
  try {
    return JSON.stringify(value).slice(0, 1000);
  } catch {
    return "[unserializable]";
  }
}

function summarizeUnknownError(error: unknown): Record<string, unknown> | null {
  if (error === undefined || error === null) return null;
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message.slice(0, 500),
      stack: error.stack?.split("\n").slice(0, 8).join(" | ") ?? null,
    };
  }
  if (typeof error === "object") {
    const record = error as Record<string, unknown>;
    return {
      name:
        typeof record.name === "string"
          ? record.name
          : ((error as { constructor?: { name?: string } }).constructor?.name ?? typeof error),
      message: typeof record.message === "string" ? record.message.slice(0, 500) : null,
      code: typeof record.code === "string" ? record.code : null,
      details: safeJson(record.details),
      hint: safeJson(record.hint),
    };
  }
  return { value: safeJson(error) };
}

export function describeBinderPayFailure(
  error: unknown,
  stage = "payment_prepare",
  correlationId: string | null = null,
): Record<string, unknown> {
  if (error instanceof BinderPayError) {
    return {
      code: error.code,
      stage: error.stage ?? stage,
      correlation_id: error.correlationId ?? correlationId,
      error_type: error.name,
      error_message: error.message.slice(0, 500),
      provider_code: error.providerCode,
      provider_message: error.providerMessage
        ? error.providerMessage.slice(0, 500)
        : null,
      http_status: error.status,
      duration_ms: error.durationMs,
      cause: summarizeUnknownError(error.cause),
    };
  }

  const record = error as
    | {
        name?: unknown;
        message?: unknown;
        code?: unknown;
        details?: unknown;
        hint?: unknown;
        stack?: unknown;
        constructor?: { name?: string };
      }
    | null;
  return {
    code: "BINDERPAY_UNEXPECTED",
    stage,
    correlation_id: correlationId,
    error_type:
      typeof record?.name === "string"
        ? record.name
        : (record?.constructor?.name ?? typeof error),
    error_message:
      typeof record?.message === "string" ? record.message.slice(0, 500) : null,
    error_code: typeof record?.code === "string" ? record.code : null,
    error_details: safeJson(record?.details),
    error_hint: safeJson(record?.hint),
    stack:
      typeof record?.stack === "string"
        ? record.stack.split("\n").slice(0, 8).join(" | ")
        : null,
    cause: summarizeUnknownError(error),
  };
}

export function logBinderPayFailure(
  context: string,
  error: unknown,
  stage = "payment_prepare",
  correlationId?: string,
): void {
  console.error(
    `[${context}] QRIS gagal disiapkan:`,
    describeBinderPayFailure(error, stage, correlationId ?? null),
  );
}