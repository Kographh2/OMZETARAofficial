"use client";

import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/lib/offline/use-online";
import { cn } from "@/lib/utils";

export function OfflineStatusIndicator({
  className,
  label = "Mode offline",
  hint = "Transaksi disimpan di perangkat dan dikirim saat koneksi kembali.",
  background = true,
  tone = "light",
}: {
  className?: string;
  label?: string;
  hint?: string;
  background?: boolean;
  tone?: "light" | "dark";
}) {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <>
      {background ? (
        <WifiOff
          aria-hidden
          className={cn(
            "pointer-events-none fixed bottom-14 right-2 z-0 h-48 w-48 sm:right-8 sm:h-64 sm:w-64",
            tone === "dark" ? "text-white/[0.045]" : "text-ink/[0.035]",
          )}
          strokeWidth={1}
        />
      ) : null}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "fixed bottom-3 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-sm -translate-x-1/2 rounded-lg border px-3 py-2 shadow-panel sm:left-auto sm:right-4 sm:translate-x-0",
          tone === "dark"
            ? "border-white/15 bg-ink text-white"
            : "border-warning/30 bg-white text-ink",
          className,
        )}
      >
        <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
          <WifiOff className="h-3.5 w-3.5" /> {label}
        </p>
        <p
          className={cn(
            "mt-0.5 text-2xs leading-5",
            tone === "dark" ? "text-white/60" : "text-muted",
          )}
        >
          {hint}
        </p>
      </div>
    </>
  );
}
