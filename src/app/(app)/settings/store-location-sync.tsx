"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, Loader2 } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import { saveStoreLocationAction } from "@/app/(app)/settings-actions";

type Status = "idle" | "requesting" | "saved" | "denied" | "error" | "unsupported";

const STATUS_COPY: Record<Status, { label: string; detail: string }> = {
  idle: {
    label: "Belum diatur",
    detail: "Klik “Deteksi ulang” untuk memberi izin lokasi browser dan menyimpan koordinat toko.",
  },
  requesting: {
    label: "Sedang mendeteksi lokasi",
    detail: "Menunggu respons perangkat. Jangan tutup halaman ini.",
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
}: {
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  updatedAt: string | null;
  disabled: boolean;
}) {
  const router = useRouter();
  const started = useRef(false);
  const [status, setStatus] = useState<Status>(latitude !== null && longitude !== null ? "saved" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const hasLocation = latitude !== null && longitude !== null;

  function detectLocation() {
    if (disabled) return;
    if (!("geolocation" in navigator) || !window.isSecureContext) {
      setStatus("unsupported");
      setMessage("Lokasi memerlukan browser yang mendukung Geolocation dan koneksi HTTPS.");
      return;
    }

    setStatus("requesting");
    setMessage(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const nextLatitude = position.coords.latitude;
        const nextLongitude = position.coords.longitude;
        const nextAccuracy = Math.round(position.coords.accuracy);

        if (
          !Number.isFinite(nextLatitude) ||
          !Number.isFinite(nextLongitude) ||
          nextLatitude < -90 ||
          nextLatitude > 90 ||
          nextLongitude < -180 ||
          nextLongitude > 180 ||
          !Number.isFinite(nextAccuracy) ||
          nextAccuracy < 0
        ) {
          setStatus("error");
          setMessage("Browser mengembalikan koordinat atau akurasi yang tidak valid.");
          return;
        }

        if (nextAccuracy > 300) {
          setStatus("error");
          setMessage(`Akurasi lokasi terlalu rendah (±${nextAccuracy} m). Coba di area terbuka dengan sinyal lebih baik.`);
          return;
        }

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
          router.refresh();
        } catch {
          setStatus("error");
          setMessage("Lokasi toko gagal disimpan. Coba lagi.");
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setStatus("denied");
          setMessage("Izin lokasi ditolak oleh peramban atau pengguna.");
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setStatus("error");
          setMessage("Sinyal lokasi tidak tersedia. Pindah ke area terbuka lalu coba lagi.");
        } else if (error.code === error.TIMEOUT) {
          setStatus("error");
          setMessage("Deteksi lokasi waktu habis. Coba lagi.");
        } else {
          setStatus("error");
          setMessage("Deteksi lokasi gagal.");
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  useEffect(() => {
    // Only request on first open when nothing is stored. Once saved, opening
    // the page never overwrites the stored coordinates.
    if (started.current || disabled || hasLocation) return;
    started.current = true;
    detectLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, hasLocation]);

  const copy = STATUS_COPY[status];
  const tone =
    status === "saved"
      ? "text-positive"
      : status === "requesting"
        ? "text-muted"
        : status === "denied" || status === "error" || status === "unsupported"
          ? "text-danger"
          : "text-warning";

  return (
    <div className="rounded border border-line bg-paper px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <LocateFixed className="h-4 w-4 text-muted" /> Lokasi toko
          </p>
          <p className={cn("mt-1 text-xs font-medium", tone)}>{copy.label}</p>
          <p className="mt-0.5 text-2xs leading-5 text-muted">{message ?? copy.detail}</p>
          {hasLocation ? (
            <p className="mt-1 break-all text-2xs text-muted">
              {Number(latitude).toFixed(6)}, {Number(longitude).toFixed(6)}
              {accuracyM !== null ? ` · akurasi ±${Math.round(accuracyM)} m` : ""}
              {updatedAt ? ` · disimpan ${formatDateTime(updatedAt)}` : ""}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={detectLocation}
          disabled={disabled || status === "requesting"}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-line bg-white px-2.5 py-1.5 text-2xs font-medium text-ink hover:bg-paper disabled:opacity-60"
        >
          {status === "requesting" ? <Loader2 className="h-3 w-3 animate-spin" /> : <LocateFixed className="h-3 w-3" />}
          Deteksi ulang
        </button>
      </div>
      <p className="mt-2 text-2xs leading-5 text-muted">
        Lokasi otomatis hanya diminta saat pertama kali dibuka dan belum tersimpan. Setelah tersimpan,
        halaman tidak menimpa koordinat; gunakan “Deteksi ulang” bila toko berpindah. Browser hanya
        memberikan perkiraan lokasi dan tidak dapat membuktikan perangkat tidak memalsukan GPS.
        Validasi pesanan dan pembayaran tetap dilakukan backend.
      </p>
    </div>
  );
}
