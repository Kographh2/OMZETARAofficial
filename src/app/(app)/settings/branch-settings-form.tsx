"use client";

import { useRef, useState, useTransition } from "react";
import { saveBranchSettingsAction, type BranchSettingsState } from "./branch-actions";

export type BranchSettingsValues = {
  id: string;
  name: string;
  taxEnabled: boolean;
  taxName: string;
  taxPercent: number;
  serviceChargeEnabled: boolean;
  serviceChargeMode: "percent" | "amount";
  serviceChargeValue: number;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  updatedAt: string | null;
};

export function BranchSettingsForm({
  branch,
  canEdit,
}: {
  branch: BranchSettingsValues;
  canEdit: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<BranchSettingsState>({ ok: false, message: "" });
  const latRef = useRef<HTMLInputElement>(null);
  const longRef = useRef<HTMLInputElement>(null);
  const accuracyRef = useRef<HTMLInputElement>(null);

  function readNumber(element: HTMLInputElement | null): number | null {
    if (!element || element.value === "") return null;
    const parsed = Number(element.value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setState({ ok: false, message: "Peramban tidak mendeteksi lokasi." });
      return;
    }
    setState({ ok: false, message: "Mendeteksi lokasi..." });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (latRef.current) latRef.current.value = String(position.coords.latitude);
        if (longRef.current) longRef.current.value = String(position.coords.longitude);
        if (accuracyRef.current) {
          accuracyRef.current.value = String(Math.round(position.coords.accuracy));
        }
        setState({
          ok: false,
          message: "Lokasi terdeteksi. Klik Simpan untuk menyimpan.",
        });
      },
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi peramban, lalu coba lagi."
            : "Gagal mendeteksi lokasi. Pastikan perangkat memiliki sinyal lokasi.";
        setState({ ok: false, message });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = {
      branchId: branch.id,
      taxEnabled: new FormData(form).get("taxEnabled") === "on",
      taxName: String(new FormData(form).get("taxName") ?? "Pajak"),
      taxPercent: readNumber(form.elements.namedItem("taxPercent") as HTMLInputElement) ?? 0,
      serviceChargeEnabled: new FormData(form).get("serviceChargeEnabled") === "on",
      serviceChargeMode: (new FormData(form).get("serviceChargeMode") as "percent" | "amount") ?? "percent",
      serviceChargeValue: readNumber(form.elements.namedItem("serviceChargeValue") as HTMLInputElement) ?? 0,
      latitude: readNumber(latRef.current),
      longitude: readNumber(longRef.current),
      accuracyM: readNumber(accuracyRef.current),
    };
    startTransition(async () => {
      const result = await saveBranchSettingsAction(payload);
      setState(result);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="taxEnabled" defaultChecked={branch.taxEnabled} disabled={!canEdit} className="h-4 w-4" />
          Aktifkan pajak
        </label>
        <label className="block text-sm text-ink">
          Nama pajak
          <input name="taxName" defaultValue={branch.taxName} disabled={!canEdit} className="input-base mt-1" />
        </label>
        <label className="block text-sm text-ink">
          Persentase pajak (%)
          <input name="taxPercent" type="number" min={0} max={100} step="0.01" defaultValue={branch.taxPercent} disabled={!canEdit} className="input-base mt-1" />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="serviceChargeEnabled" defaultChecked={branch.serviceChargeEnabled} disabled={!canEdit} className="h-4 w-4" />
          Aktifkan service charge
        </label>
        <label className="block text-sm text-ink">
          Mode service
          <select name="serviceChargeMode" disabled={!canEdit} defaultValue={branch.serviceChargeMode} className="input-base mt-1">
            <option value="percent">Persentase</option>
            <option value="amount">Nominal</option>
          </select>
        </label>
        <label className="block text-sm text-ink">
          Nilai service (Rp / %)
          <input name="serviceChargeValue" type="number" min={0} step="0.01" defaultValue={branch.serviceChargeValue} disabled={!canEdit} className="input-base mt-1" />
        </label>
      </div>

      <div className="rounded border border-line bg-paper p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-ink">Lokasi cabang</p>
          <button type="button" onClick={detectLocation} disabled={!canEdit} className="btn-secondary text-xs">
            Deteksi ulang
          </button>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="block text-xs text-muted">
            Latitude
            <input ref={latRef} name="latitude" type="number" step="any" defaultValue={branch.latitude ?? ""} disabled={!canEdit} className="input-base mt-1" />
          </label>
          <label className="block text-xs text-muted">
            Longitude
            <input ref={longRef} name="longitude" type="number" step="any" defaultValue={branch.longitude ?? ""} disabled={!canEdit} className="input-base mt-1" />
          </label>
          <label className="block text-xs text-muted">
            Akurasi (m)
            <input ref={accuracyRef} name="accuracyM" type="number" min={0} step="1" defaultValue={branch.accuracyM ?? ""} disabled={!canEdit} className="input-base mt-1" />
          </label>
        </div>
        <p className="mt-2 text-2xs leading-4 text-muted">
          {branch.latitude !== null && branch.longitude !== null
            ? `Tersimpan: ${branch.latitude.toFixed(6)}, ${branch.longitude.toFixed(6)}${branch.accuracyM !== null ? ` (akurasi ${Math.round(branch.accuracyM)} m)` : ""}${branch.updatedAt ? ` · ${new Date(branch.updatedAt).toLocaleString("id-ID")}` : ""}`
            : "Belum diatur. Gunakan Deteksi ulang atau masukkan koordinat manually."}
        </p>
      </div>

      {state.message ? (
        <p role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
          {state.message}
        </p>
      ) : null}

      {canEdit ? (
        <button type="submit" disabled={pending} className="btn-primary text-xs">
          {pending ? "Menyimpan..." : "Simpan pengaturan cabang"}
        </button>
      ) : (
        <p className="text-2xs text-muted">Anda hanya dapat melihat pengaturan cabang ini.</p>
      )}
    </form>
  );
}
