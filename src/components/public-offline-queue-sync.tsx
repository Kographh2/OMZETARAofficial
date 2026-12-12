"use client";

import { useEffect } from "react";
import { submitQueuedPublicOrderAction } from "@/app/order/[slug]/actions";
import {
  listQueuedPublicOrders,
  listQueuedPublicSlugs,
  recordRejectedPublicOrder,
  recordSyncedPublicOrder,
  removeQueuedPublicOrder,
} from "@/lib/offline/queue";
import { useOnlineStatus } from "@/lib/offline/use-online";

/**
 * Drains queued customer orders even when the customer has navigated away from
 * the store page. Each replay is idempotent; the server remains authoritative.
 */
export function PublicOfflineQueueSync() {
  const online = useOnlineStatus();

  useEffect(() => {
    if (!online) return;
    let cancelled = false;

    async function drain() {
      for (const slug of listQueuedPublicSlugs()) {
        const rows = listQueuedPublicOrders(slug);
        for (const queued of rows) {
          if (cancelled) return;
          try {
            const result = await submitQueuedPublicOrderAction({
              slug,
              payload: queued.payload,
            });
            if (result.ok) {
              recordSyncedPublicOrder(slug, {
                ref: queued.summary.receiptRef,
                orderNumber: result.order.order_number,
                token: result.order.public_token,
              });
              removeQueuedPublicOrder(slug, queued.id);
              continue;
            }
            if (result.code === "expired" || result.code === "invalid") {
              recordRejectedPublicOrder(slug, {
                id: queued.id,
                ref: queued.summary.receiptRef,
                reason: result.error,
              });
              removeQueuedPublicOrder(slug, queued.id);
              continue;
            }
          } catch {
            return;
          }
        }
      }
    }

    void drain();
    return () => {
      cancelled = true;
    };
  }, [online]);

  return null;
}
