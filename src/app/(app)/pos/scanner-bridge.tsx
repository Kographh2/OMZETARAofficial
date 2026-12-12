"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, ScanLine } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { acknowledgeScanEventAction } from "@/app/(app)/pos/scan-actions";
import type { PosProduct } from "@/app/(app)/pos/pos-client";

interface ScanEventRow {
  id: string;
  payload: string;
  branch_id: string | null;
  received_at: string;
}

export function PosScannerBridge({
  tenantId,
  branchId,
  products,
  onProduct,
}: {
  tenantId: string;
  branchId: string;
  products: PosProduct[];
  onProduct: (product: PosProduct) => void;
}) {
  const [status, setStatus] = useState<"connecting" | "ready" | "offline" | "error">("connecting");
  const [message, setMessage] = useState<string | null>(null);
  const productsRef = useRef(products);
  const branchRef = useRef(branchId);
  const onProductRef = useRef(onProduct);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  productsRef.current = products;
  branchRef.current = branchId;
  onProductRef.current = onProduct;

  useEffect(() => {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setStatus("offline");
      return;
    }

    function showMessage(text: string) {
      setMessage(text);
      if (clearTimer.current) clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(() => setMessage(null), 4000);
    }

    const channel = supabase
      .channel(`pos-scanner:${tenantId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "scanner_scan_events", filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          const row = payload.new as unknown as ScanEventRow;
          if (!row?.id || typeof row.payload !== "string") return;
          if (row.branch_id && branchRef.current && row.branch_id !== branchRef.current) return;

          const code = row.payload.trim();
          const product = productsRef.current.find(
            (item) => item.sku?.trim().toLowerCase() === code.toLowerCase(),
          );
          if (product && product.is_available) {
            onProductRef.current(product);
            void acknowledgeScanEventAction(row.id, "consumed").catch(() => undefined);
            showMessage(`${product.name} ditambahkan dari scanner.`);
            return;
          }

          void acknowledgeScanEventAction(row.id, "rejected").catch(() => undefined);
          showMessage(`Kode ${code.slice(0, 40)} tidak cocok dengan SKU produk.`);
        },
      )
      .subscribe((state) => {
        if (state === "SUBSCRIBED") setStatus("ready");
        else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") setStatus("error");
        else if (state === "CLOSED") setStatus("offline");
      });

    return () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [tenantId]);

  const tone =
    status === "ready"
      ? "border-positive/25 bg-positiveSoft text-positive"
      : status === "connecting"
        ? "border-line bg-paper text-muted"
        : "border-warning/25 bg-warningSoft text-warning";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-2xs font-medium ${tone}`}>
        {status === "connecting" ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanLine className="h-3 w-3" />}
        {status === "ready"
          ? "Scanner siap"
          : status === "connecting"
            ? "Menghubungkan scanner…"
            : status === "error"
              ? "Scanner terputus"
              : "Scanner nonaktif"}
      </span>
      {message ? <span className="text-2xs text-muted">{message}</span> : null}
    </div>
  );
}
