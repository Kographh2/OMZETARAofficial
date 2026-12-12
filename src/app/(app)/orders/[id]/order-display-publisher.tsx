"use client";

import { MonitorSmartphone } from "lucide-react";
import { useCustomerDisplayPublisher } from "@/components/customer-display-publisher";
import type { CustomerDisplayState } from "@/lib/customer-display";

export function OrderDisplayPublisher({
  channelKey,
  state,
}: {
  channelKey: string | null;
  state: CustomerDisplayState;
}) {
  const status = useCustomerDisplayPublisher(channelKey, state);
  if (!channelKey) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-line bg-white/95 px-2.5 py-1 text-2xs font-medium text-muted shadow-sm">
      <MonitorSmartphone className="h-3 w-3" />
      {status === "connected"
        ? "Layar pelanggan terhubung"
        : status === "error" || status === "offline"
          ? "Layar pelanggan terputus"
          : "Menghubungkan layar pelanggan"}
    </div>
  );
}
