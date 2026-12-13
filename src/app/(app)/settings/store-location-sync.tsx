"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, Loader2, MapPin, Pencil } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import { saveStoreLocationAction } from "@/app/(app)/settings-actions";
import {
  describeLocationError,
  getGeolocationPermissionState,
  getCurrentPositionWithFallback,
  isGeolocationAvailable,
  type LocationPermissionState,
} from "@/lib/location-client";
import { LocationGuide } from "@/components/location-guide";

type Status = "idle" | "requesting" | "saving" | "saved" | "denied" | "error" | "unsupported";

const STATUS_COPY: Record<Status, { label: string; detail: string }> = {
  idle: {
    label: "Belum diatur",
    detail: "Klik “Deteksi lokasi” untuk memberi izin lokasi browser dan menyimpan koordinat toko. Bila lokasi perangkat tidak tersedia, isi koordinat manual.",
  },
  requesting: {
    label: "Sedang mendeteksi lokasi",
    detail: "Menunggu respons perangkat. Jangan tutup halaman ini.",
  },
  saving: {
    label: "Menyimpan lokasi",
    detail: "Mengirim koordinat ke server. Harap tunggu sebentar.",
  },
  saved: {
    label: "Lokasi berhasil disimpan",
    detail: "Koordinat tersimpan untuk tenant dan cabang ini. Gunakan “Deteksi ulang” bila toko berpindah.",
  },
  denied: {
    label: "Izin lokasi ditolak",
    detail:
      "Aktifkan izin lokasi untuk situs ini di pengaturan peramban (ikon gembok/settings di address bar), lalu buka kembali halaman ini dan klik “Deteksi ulang”.",
  },
  error: {
    label: "Gagal mendeteksi lokasi",
    detail:
      "Pastikan perangkat di area terbuka dengan sinyal GPS baik, izin lokasi aktif, dan halaman dibuka via HTTPS. Coba lagi setelah kondisi itu terpenuhi.",
  },
  unsupported: {
    label: "Lokasi tidak didukung",
    detail:
      "Browser ini tidak menyediakan Geolocation atau halaman ini tidak berjalan via HTTPS. Gunakan browser yang mendukung lokasi.",
  },
};

export function StoreLocationSync({
  latitude,
  longitude,
  accuracyM,
  updatedAt,
  disabled,
  showTitle = false,
}: {
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  updatedAt: string | null;
  disabled: boolean;
  showTitle?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>(latitude !== null && longitude !== null ? "saved" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const [permission, setPermission] = useState<LocationPermissionState>("unknown");
  const [showManual, setShowManual] = useState(false);
  const [manualLatitude, setManualLatitude] = useState(latitude?.toString() ?? "");
  const [manualLongitude, setManualLongitude] = useState(longitude?.toString() ?? "");
  const [manualAccuracy, setManualAccuracy] = useState("100");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const hasLocation = latitude !== null && longitude !== null;

  function isValidCoordinate(nextLatitude: number, nextLongitude: number): boolean {
    return (
      Number.isFinite(nextLatitude) &&
      Number.isFinite(nextLongitude) &&
      nextLatitude >= -90 &&
      nextLatitude <= 90 &&
      nextLongitude >= -180 &&
      nextLongitude <= 180
    );
  }

  async function persist(
    nextLatitude: number,
    nextLongitude: number,
    nextAccuracy: number,
  ): Promise<void> {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setStatus("saving");
    setMessage(null);
    try {
      const result = await saveStoreLocationAction({
        latitude: nextLatitude,
        longitude: nextLongitude,
        accuracyM: nextAccuracy,
      });
      if (!result.ok) {
        setStatus("error");
        setMessage(result.message);
        return;
      }
      setStatus("saved");
      setMessage(result.message);
      setShowManual(false);
      router.refresh();
    } catch {
      setStatus("error");
      setMessage("Lokasi toko gagal disimpan. Coba lagi.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function detectLocation() {
    if (disabled || savingRef.current || status === "requesting") return;
    if (!isGeolocationAvailable()) {
      setStatus("unsupported");
      setMessage("Browser atau perangkat ini tidak mendukung deteksi lokasi. Gunakan koordinat manual.");
      setShowManual(true);
      return;
    }
    if (!window.isSecureContext) {
      setStatus("unsupported");
      setMessage("Deteksi lokasi membutuhkan koneksi HTTPS. Buka halaman melalui https:// atau localhost.");
      setShowManual(true);
      return;
    }

    setStatus("requesting");
    setMessage(null);
    const nextPermission = await getGeolocationPermissionState();
    setPermission(nextPermission);
    if (nextPermission === "denied") {
      setStatus("denied");
      setMessage("Izin lokasi ditolak. Aktifkan izin lokasi browser dan perangkat, lalu coba lagi.");
      setShowManual(true);
      return;
    }

    try {
      const position = await getCurrentPositionWithFallback();
      const nextLatitude = position.coords.latitude;
      const nextLongitude = position.coords.longitude;
      const nextAccuracy = Math.round(position.coords.accuracy);
      if (!isValidCoordinate(nextLatitude, nextLongitude) || !Number.isFinite(nextAccuracy) || nextAccuracy < 0) {
        setStatus("error");
        setMessage("Browser mengembalikan koordinat atau akurasi yang tidak valid.");
        return;
      }
      if (nextAccuracy > 300) {
        setStatus("error");
        setMessage(`Akurasi lokasi terlalu rendah (±${nextAccuracy} m). Coba di area terbuka, atau masukkan koordinat manual.`);
        setShowManual(true);
        return;
      }
      await persist(nextLatitude, nextLongitude, nextAccuracy);
    } catch (error) {
      const failure = describeLocationError(error);
      setStatus(failure.code === "permission_denied" ? "denied" : failure.code === "unsupported" ? "unsupported" : "error");
      setMessage(failure.message);
      if (failure.code !== "insecure") setShowManual(true);
    }
  }

  async function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || savingRef.current) return;
    const nextLatitude = Number(manualLatitude);
    const nextLongitude = Number(manualLongitude);
    const nextAccuracy = Number(manualAccuracy);
    if (!isValidCoordinate(nextLatitude, nextLongitude)) {
      setStatus("error");
      setMessage("Masukkan latitude dan longitude yang valid (latitude -90 sampai 90, longitude -180 sampai 180).");
      return;
    }
    if (!Number.isFinite(nextAccuracy) || nextAccuracy < 1 || nextAccuracy > 300) {
      setStatus("error");
      setMessage("Masukkan akurasi manual antara 1 dan 300 meter.");
      return;
    }
    await persist(nextLatitude, nextLongitude, nextAccuracy);
  }

  const copy = STATUS_COPY[status];
  const tone =
    status === "saved"
      ? "text-positive"
      : status === "requesting" || status === "saving"
        ? "text-muted"
        : status === "denied" || status === "error" || status === "unsupported"
          ? "text-danger"
          : "text-warning";

  return (
    <div className="rounded border border-line bg-paper px-3 py-3">
      {showTitle ? (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <LocateFixed className="h-4 w-4 text-muted" /> Lokasi toko
        </p>
      ) : null}
      <p className={cn("mt-1 text-xs font-medium", tone)} aria-live="polite">
        {copy.label}
      </p>
      <p className="mt-0.5 text-2xs leading-5 text-muted" aria-live="polite">
        {message ?? copy.detail}
      </p>
      {hasLocation ? (
        <p className="mt-1 break-all text-2xs text-muted">
          {Number(latitude).toFixed(6)}, {Number(longitude).toFixed(6)}
          {accuracyM !== null ? ` · akurasi ±${Math.round(accuracyM)} m` : ""}
          {updatedAt ? ` · disimpan ${formatDateTime(updatedAt)}` : ""}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void detectLocation()}
          disabled={disabled || status === "requesting" || status === "saving"}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper disabled:opacity-60"
        >
          {status === "requesting" || status === "saving" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          {hasLocation ? "Deteksi ulang" : "Deteksi lokasi"}
        </button>
        <button
          type="button"
          onClick={() => setShowManual((current) => !current)}
          disabled={disabled}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper disabled:opacity-60"
        >
          <Pencil className="h-3.5 w-3.5" />
          {showManual ? "Sembunyikan manual" : "Lokasi manual"}
        </button>
      </div>

      {showManual ? (
        <form onSubmit={submitManual} className="mt-3 space-y-2 rounded border border-line bg-white p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-ink">
            <MapPin className="h-3.5 w-3.5 text-muted" /> Masukkan koordinat toko
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block text-2xs text-muted">
              Latitude
              <input
                value={manualLatitude}
                onChange={(event) => setManualLatitude(event.target.value)}
                inputMode="decimal"
                placeholder="-6.200000"
                className="input-base mt-1"
                required
              />
            </label>
            <label className="block text-2xs text-muted">
              Longitude
              <input
                value={manualLongitude}
                onChange={(event) => setManualLongitude(event.target.value)}
                inputMode="decimal"
                placeholder="106.816666"
                className="input-base mt-1"
                required
              />
            </label>
            <label className="block text-2xs text-muted">
              Akurasi (±m)
              <input
                value={manualAccuracy}
                onChange={(event) => setManualAccuracy(event.target.value)}
                type="number"
                min={1}
                max={300}
                step={1}
                className="input-base mt-1"
                required
              />
            </label>
          </div>
          {manualLatitude && manualLongitude ? (
            <p className="text-2xs leading-5 text-muted">
              Pratinjau: {Number(manualLatitude).toFixed(6)}, {Number(manualLongitude).toFixed(6)}
              {manualAccuracy ? ` · akurasi ±${Math.round(Number(manualAccuracy))} m` : ""}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[38px] items-center gap-1 rounded bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-ink/85 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan lokasi manual
          </button>
        </form>
      ) : null}

      <p className="mt-2 text-2xs leading-5 text-muted">
        Lokasi hanya diminta ketika tombol ditekan. Setelah tersimpan, pembukaan halaman tidak menimpa
        koordinat. Browser memberikan perkiraan lokasi dan tidak membuktikan perangkat tidak memalsukan
        GPS; validasi pembayaran tunai tetap dilakukan backend.
        {permission === "denied" ? " Izin lokasi saat ini ditolak." : ""}
        {permission === "unknown" ? " Permissions API tidak tersedia; deteksi langsung tetap diuji." : ""}
      </p>
      <LocationGuide />
    </div>
  );
}
