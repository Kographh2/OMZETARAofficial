export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function unauthorized(message = "Autentikasi diperlukan."): AppError {
  return new AppError("UNAUTHORIZED", message, 401);
}

export function forbidden(message = "Akses ditolak."): AppError {
  return new AppError("FORBIDDEN", message, 403);
}

export function notFound(message = "Resource tidak ditemukan."): AppError {
  return new AppError("RESOURCE_NOT_FOUND", message, 404);
}

export function conflict(message: string, details?: unknown): AppError {
  return new AppError("CONFLICT", message, 409, details);
}

export function validation(message: string, details?: unknown): AppError {
  return new AppError("VALIDATION_ERROR", message, 422, details);
}

export function tooManyRequests(message = "Terlalu banyak permintaan."): AppError {
  return new AppError("RATE_LIMITED", message, 429);
}

export function unconfigured(message = "Layanan belum dikonfigurasi."): AppError {
  return new AppError("SERVICE_UNAVAILABLE", message, 503);
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
