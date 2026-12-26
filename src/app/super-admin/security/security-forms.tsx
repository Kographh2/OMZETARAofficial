"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import type { MfaEnrollState, MfaVerifyState } from "@/lib/mfa-shared";
import {
  confirmTotpSetupAction,
  startTotpEnrollmentAction,
  verifySuperAdminMfaAction,
} from "@/app/super-admin/security/actions";

const initialEnroll: MfaEnrollState = { status: "idle" };
const initialVerify: MfaVerifyState = { status: "idle" };

export function TotpSetupForm() {
  const [enrollState, enrollAction, enrollPending] = useActionState(startTotpEnrollmentAction, initialEnroll);
  const [verifyState, verifyAction, verifyPending] = useActionState(confirmTotpSetupAction, initialVerify);
  const [copied, setCopied] = useState(false);

  async function copySecret() {
    if (!enrollState.secret) return;
    try {
      await navigator.clipboard.writeText(enrollState.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      {enrollState.status === "error" ? <Alert tone="danger">{enrollState.message}</Alert> : null}
      {enrollState.status !== "ready" ? (
        <form action={enrollAction}>
          <button
            type="submit"
            disabled={enrollPending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-60"
          >
            {enrollPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {enrollPending ? "Menyiapkan…" : "Mulai setup autentikator"}
          </button>
        </form>
      ) : (
        <>
          <div className="rounded-lg border border-line bg-white p-4">
            <p className="text-sm font-semibold text-ink">Pindai QR dengan aplikasi autentikator</p>
            <p className="mt-1 text-xs leading-5 text-muted">Gunakan Google Authenticator, Aegis, 1Password, atau aplikasi TOTP lain. Jangan bagikan QR ini.</p>
            {enrollState.qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={enrollState.qrDataUrl} alt="QR TOTP Admin OMZETARA" className="mx-auto mt-3 h-48 w-48 rounded border border-line bg-white p-2" />
            ) : null}
            <p className="mt-3 text-2xs text-muted">Tidak bisa memindai? Masukkan kunci ini secara manual:</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded border border-line bg-paper px-2 py-1.5 font-mono text-xs text-ink">{enrollState.secret}</code>
              <button type="button" onClick={copySecret} className="rounded border border-line p-1.5 text-muted hover:bg-paper hover:text-ink" aria-label="Salin kunci">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <form action={verifyAction} className="space-y-3 rounded-lg border border-line bg-white p-4">
            <input type="hidden" name="factorId" value={enrollState.factorId ?? ""} />
            <label className="block text-xs font-medium text-muted" htmlFor="setupCode">
              Kode 6 digit
              <input
                id="setupCode"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                className="input-base mt-1 text-center font-mono text-lg tracking-[0.3em]"
                placeholder="000000"
              />
            </label>
            {verifyState.status === "error" ? <Alert tone="danger">{verifyState.message}</Alert> : null}
            <button type="submit" disabled={verifyPending} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-60">
              {verifyPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {verifyPending ? "Memverifikasi…" : "Aktifkan MFA"}
            </button>
          </form>
        </>
      )}
      <p className="text-2xs leading-5 text-muted">
        MFA melindungi akses platform. Jika perangkat hilang, pemulihan harus dilakukan oleh operator Supabase dengan
        akses langsung; tidak ada bypass dari UI.
      </p>
    </div>
  );
}

export function TotpChallengeForm({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState(verifySuperAdminMfaAction, initialVerify);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="factorId" value={factorId} />
      <label className="block text-xs font-medium text-muted" htmlFor="mfaCode">
        Kode autentikator
        <input
          id="mfaCode"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          className="input-base mt-1 text-center font-mono text-lg tracking-[0.3em]"
          placeholder="000000"
        />
      </label>
      {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
      <button type="submit" disabled={pending} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-60">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
        {pending ? "Memverifikasi…" : "Verifikasi dan lanjut"}
      </button>
    </form>
  );
}
