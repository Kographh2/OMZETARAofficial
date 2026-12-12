"use client";

import { useEffect, useRef, useState } from "react";
import { LocateFixed, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { saveStoreLocationAction } from "@/app/(app)/settings-actions";

type LocationStatus = "idle" | "requesting" | "saved" | "denied" | "error" | "unsupported";

export function PosLocationSync() {
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!("geolocation" in navigator)) {
      setStatus("unsupported");
      setMessage("Browser ini tidak mendukung lokasi. Lokasi toko dapat diatur dari perangkat lain.");
      return;
    }

    setStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void saveStoreLocationAction({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: Math.round(position.coords.accuracy),
        })
          .then((result) => {
            if (result.ok) {
              setStatus("saved");
              setMessage(result.message);
              return;
            }
            setStatus("error");
            setMessage(result.message);
          })
          .catch(() => {
            setStatus("error");
            setMessage("Lokasi toko gagal disimpan.");
          });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setStatus("denied");
          setMessage("Izin lokasi ditolak. Pembayaran tunai online tetap terkunci sampai lokasi toko terdeteksi.");
        } else {
          setStatus("error");
          setMessage("Lokasi belum terdeteksi. Coba buka ulang POS di area terbuka.");
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  }, []);

  const tone =
    status === "saved"
      ? "border-positive/25 bg-positiveSoft text-positive"
      : status === "requesting" || status === "idle"
        ? "border-line bg-white text-muted"
        : "border-warning/25 bg-warningSoft text-warning";

  return (
    <div className={cn("mb-3 flex items-start gap-2 rounded border px-3 py-2 text-2xs leading-4", tone)}>
      {status === "requesting" ? (
        <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" />
      ) : (
        <LocateFixed className="mt-0.5 h-3 w-3 shrink-0" />
      )}
      <span>
        {status === "saved"
          ? "Lokasi toko aktif untuk pembayaran tunai online."
          : status === "requesting"
            ? "Mendeteksi lokasi toko…"
            : message ?? "Mendeteksi lokasi toko…"}
      </span>
    </div>
  );
}
