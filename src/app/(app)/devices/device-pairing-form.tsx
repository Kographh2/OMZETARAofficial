"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Smartphone } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { Field } from "@/components/ui/layout";
import type { PairingFormState } from "@/lib/scanner-shared";
import { createDevicePairingAction } from "@/app/(app)/devices/actions";

const initialState: PairingFormState = { status: "idle" };

export function DevicePairingForm({
  branches,
}: {
  branches: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(createDevicePairingAction, initialState);
  const [copied, setCopied] = useState(false);

  async function copyPairUrl() {
    if (!state.pairUrl) return;
    try {
      await navigator.clipboard.writeText(state.pairUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      {state.status === "error" ? <Alert tone="danger" className="mb-3">{state.message}</Alert> : null}
      {state.status === "success" ? (
        <div className="mb-4 rounded border border-accent/30 bg-accent/5 p-3">
          <div className="flex gap-3">
            {state.qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.qrDataUrl} alt={`QR pairing ${state.deviceName ?? "perangkat"}`} className="h-28 w-28 shrink-0 rounded border border-line bg-white p-1" />
            ) : null}
            <div className="min-w-0 text-xs leading-5">
              <p className="font-semibold text-ink">{state.deviceName}</p>
              <p className="text-muted">{state.message}</p>
              <p className="mt-1 text-2xs text-muted">
                Berlaku sampai {state.expiresAt ? new Date(state.expiresAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"}.
                Token satu kali; jangan bagikan tautan ini.
              </p>
              <button type="button" onClick={copyPairUrl} className="mt-2 inline-flex items-center gap-1 rounded border border-line bg-white px-2 py-1 text-2xs font-medium text-ink hover:bg-paper">
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? "Tersalin" : "Salin tautan pairing"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <form action={action} className="space-y-3">
        <Field label="Nama perangkat" htmlFor="deviceName">
          <input id="deviceName" name="deviceName" required maxLength={80} className="input-base" placeholder="Ponsel kasir 1" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Jenis" htmlFor="deviceType">
            <select id="deviceType" name="deviceType" defaultValue="phone_camera" className="input-base">
              <option value="phone_camera">Kamera ponsel</option>
              <option value="hid_scanner">Scanner HID USB/Bluetooth</option>
              <option value="customer_display">Layar pelanggan</option>
            </select>
          </Field>
          <Field label="Cabang" htmlFor="branchId">
            <select id="branchId" name="branchId" className="input-base">
              <option value="">Semua cabang</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <SubmitButton className="w-full" disabled={pending} pendingLabel="Membuat tautan…">
          <Smartphone className="h-4 w-4" /> Buat tautan pairing
        </SubmitButton>
        <p className="text-2xs leading-5 text-muted">
          Token pairing acak, sekali pakai, dan berlaku 10 menit. Kredensial permanen tidak pernah ditaruh di QR.
        </p>
      </form>
    </div>
  );
}
