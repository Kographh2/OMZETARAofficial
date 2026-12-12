export interface MfaEnrollState {
  status: "idle" | "loading" | "ready" | "error" | "done";
  factorId?: string;
  secret?: string;
  qrDataUrl?: string;
  message?: string;
}

export interface MfaVerifyState {
  status: "idle" | "loading" | "error" | "done";
  message?: string;
}
