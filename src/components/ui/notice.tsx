"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function NoticeFromQuery() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const message = searchParams.get("notif");
  const kind = searchParams.get("kind") || "info";

  useEffect(() => {
    setVisible(Boolean(message));
  }, [message]);

  if (!message || !visible) return null;

  const isError = kind === "error";
  const isSuccess = kind === "success" || kind === "ok";
  const Icon = isError ? AlertTriangle : isSuccess ? CheckCircle2 : Info;

  function dismiss() {
    setVisible(false);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("notif");
    params.delete("kind");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto max-w-lg sm:left-auto sm:right-4 sm:top-4 sm:mx-0">
      <div
        role="status"
        className={cn(
          "flex items-start gap-2.5 rounded-md border bg-white px-3.5 py-3 shadow-lift",
          isError ? "border-danger/30" : isSuccess ? "border-positive/30" : "border-line",
        )}
      >
        <Icon
          className={cn(
            "mt-0.5 h-4 w-4 shrink-0",
            isError ? "text-danger" : isSuccess ? "text-positive" : "text-info",
          )}
          aria-hidden
        />
        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink">{message}</p>
        <button
          type="button"
          onClick={dismiss}
          className="rounded p-1 text-muted hover:bg-paper hover:text-ink"
          aria-label="Tutup notifikasi"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
