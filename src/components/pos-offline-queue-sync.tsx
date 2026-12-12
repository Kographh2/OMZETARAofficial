"use client";

import { useEffect } from "react";
import { syncPosOrderAction } from "@/app/(app)/order-actions";
import {
  listQueuedPosOrders,
  recordRejectedPosOrder,
  recordSyncedPosOrder,
  removeQueuedPosOrder,
} from "@/lib/offline/queue";
import { useOnlineStatus } from "@/lib/offline/use-online";

/**
 * Drains the cashier's local offline queue while any tenant app page is open.
 * POS page also drains; idempotency keys make concurrent replays safe.
 */
export function PosOfflineQueueSync({
  tenantId,
  cashierId,
}: {
  tenantId: string;
  cashierId: string;
}) {
  const online = useOnlineStatus();

  useEffect(() => {
    if (!online) return;
    let cancelled = false;

    async function drain() {
      const rows = listQueuedPosOrders(tenantId, cashierId);
      for (const queued of rows) {
        if (cancelled) return;
        try {
          const result = await syncPosOrderAction({
            payload: queued.payload,
            offlineQueuedAt: queued.queuedAt,
          });
          if (result.ok) {
            recordSyncedPosOrder(tenantId, cashierId, {
              ref: queued.summary.receiptRef,
              orderId: result.order.order_id,
              orderNumber: result.order.order_number,
              replayed: result.order.replayed,
            });
            removeQueuedPosOrder(tenantId, cashierId, queued.id);
            continue;
          }
          if (result.code === "expired" || result.code === "invalid") {
            recordRejectedPosOrder(tenantId, cashierId, {
              id: queued.id,
              ref: queued.summary.receiptRef,
              reason: result.error,
            });
            removeQueuedPosOrder(tenantId, cashierId, queued.id);
            continue;
          }
        } catch {
          return;
        }
      }
    }

    void drain();
    return () => {
      cancelled = true;
    };
  }, [online, tenantId, cashierId]);

  return null;
}
