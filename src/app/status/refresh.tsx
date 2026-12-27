"use client";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
export function Refresh() {
  const router = useRouter();
  const [busy, start] = useTransition();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <button
      type="button"
      className="text-sm font-medium text-accent"
      disabled={busy}
      onClick={() => start(() => router.refresh())}
    >
      {busy ? "Memeriksa…" : "Periksa lagi"}
    </button>
  );
}
