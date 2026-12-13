import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clearRejectedPosOrders,
  clearRejectedPublicOrders,
  clearSyncedPosOrders,
  clearSyncedPublicOrders,
  enqueuePosOrder,
  enqueuePublicOrder,
  listQueuedPosOrders,
  listQueuedPublicOrders,
  listQueuedPublicSlugs,
  listRejectedPosOrders,
  listRejectedPublicOrders,
  listSyncedPosOrders,
  listSyncedPublicOrders,
  recordRejectedPosOrder,
  recordRejectedPublicOrder,
  recordSyncedPosOrder,
  recordSyncedPublicOrder,
  removeQueuedPosOrder,
  removeQueuedPublicOrder,
  type QueuedPosOrder,
  type QueuedPublicOrder,
  type SyncedPublicOrder,
} from "./queue";

class MemoryStorage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;
let sequence = 0;

function installWindow(target: MemoryStorage): void {
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: target,
    dispatchEvent: () => true,
  };
}

function posOrder(overrides: Partial<QueuedPosOrder> = {}): QueuedPosOrder {
  sequence += 1;
  return {
    id: `pos-queue-${sequence}`,
    queuedAt: "2026-06-15T00:00:00.000Z",
    payload: {
      orderType: "takeaway",
      items: [
        {
          productId: "00000000-0000-4000-8000-000000000001",
          quantity: 1,
          optionValueIds: [],
        },
      ],
      idempotencyKey: `pos-idem-${sequence}`,
      payment: { method: "cash", cashReceivedIdr: 20_000 },
    },
    summary: {
      receiptRef: `POS-${sequence}`,
      customerName: null,
      orderType: "takeaway",
      itemCount: 1,
      totalIdr: 15_000,
    },
    ...overrides,
  };
}

function publicOrder(overrides: Partial<QueuedPublicOrder> = {}): QueuedPublicOrder {
  sequence += 1;
  return {
    id: `public-queue-${sequence}`,
    queuedAt: "2026-06-15T00:00:00.000Z",
    slug: "warung-sari",
    payload: {
      orderType: "takeaway",
      customerName: "Pelanggan",
      paymentMethod: "cash",
      location: {
        latitude: -6.2,
        longitude: 106.816666,
        accuracyM: 20,
        capturedAt: "2026-06-15T00:00:00.000Z",
      },
      items: [
        {
          productId: "00000000-0000-4000-8000-000000000001",
          quantity: 1,
          optionValueIds: [],
        },
      ],
      idempotencyKey: `public-idem-${sequence}`,
      offlineQueuedAt: "2026-06-15T00:00:00.000Z",
    },
    summary: {
      receiptRef: `OFF-${sequence}`,
      customerName: "Pelanggan",
      itemCount: 1,
      totalIdr: 15_000,
    },
    ...overrides,
  };
}

beforeEach(() => {
  storage = new MemoryStorage();
  installWindow(storage);
});

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("POS offline queue", () => {
  it("keeps queues isolated per tenant and cashier", () => {
    const order = posOrder();
    expect(enqueuePosOrder("tenant-a", "cashier-1", order).ok).toBe(true);

    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(1);
    expect(listQueuedPosOrders("tenant-a", "cashier-2")).toHaveLength(0);
    expect(listQueuedPosOrders("tenant-b", "cashier-1")).toHaveLength(0);
  });

  it("does not duplicate an idempotency key on retry", () => {
    const first = posOrder();
    const replay = posOrder({ payload: { ...first.payload } });
    replay.payload.idempotencyKey = first.payload.idempotencyKey;

    expect(enqueuePosOrder("tenant-a", "cashier-1", first).ok).toBe(true);
    expect(enqueuePosOrder("tenant-a", "cashier-1", replay).ok).toBe(true);
    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(1);
  });

  it("caps the queue at 100 transactions", () => {
    for (let index = 0; index < 100; index += 1) {
      expect(enqueuePosOrder("tenant-a", "cashier-1", posOrder()).ok).toBe(true);
    }
    const overflow = enqueuePosOrder("tenant-a", "cashier-1", posOrder());
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error).toContain("Antrean offline penuh");
    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(100);
  });

  it("removes a synced transaction and clears the storage key", () => {
    const order = posOrder();
    enqueuePosOrder("tenant-a", "cashier-1", order);
    removeQueuedPosOrder("tenant-a", "cashier-1", order.id);

    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(0);
    expect(storage.length).toBe(0);
  });

  it("reports a storage failure instead of acknowledging the transaction", () => {
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const result = enqueuePosOrder("tenant-a", "cashier-1", posOrder());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("Penyimpanan perangkat penuh");
  });

  it("keeps the ten latest synced receipt links scoped per cashier", () => {
    for (let index = 1; index <= 12; index += 1) {
      recordSyncedPosOrder("tenant-a", "cashier-1", {
        ref: `POS-${index}`,
        orderId: `order-${index}`,
        orderNumber: `ORD-${index}`,
        replayed: false,
      });
    }
    const rows = listSyncedPosOrders("tenant-a", "cashier-1");
    expect(rows).toHaveLength(10);
    expect(rows[0]?.orderNumber).toBe("ORD-3");
    expect(rows.at(-1)?.orderNumber).toBe("ORD-12");
    expect(listSyncedPosOrders("tenant-a", "cashier-2")).toHaveLength(0);
    expect(listSyncedPosOrders("tenant-b", "cashier-1")).toHaveLength(0);
  });

  it("can clear the synced receipt history without touching the queue", () => {
    const order = posOrder();
    enqueuePosOrder("tenant-a", "cashier-1", order);
    recordSyncedPosOrder("tenant-a", "cashier-1", {
      ref: "POS-OLD",
      orderId: "order-old",
      orderNumber: "ORD-OLD",
      replayed: false,
    });
    clearSyncedPosOrders("tenant-a", "cashier-1");

    expect(listSyncedPosOrders("tenant-a", "cashier-1")).toHaveLength(0);
    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(1);
  });

  it("records rejected transactions without resurrecting the queue", () => {
    for (let index = 1; index <= 22; index += 1) {
      recordRejectedPosOrder("tenant-a", "cashier-1", {
        id: `order-${index}`,
        ref: `POS-${index}`,
        reason: "Transaksi offline sudah kedaluwarsa.",
      });
    }
    const rows = listRejectedPosOrders("tenant-a", "cashier-1");
    expect(rows).toHaveLength(20);
    expect(rows[0]?.ref).toBe("POS-3");
    expect(listQueuedPosOrders("tenant-a", "cashier-1")).toHaveLength(0);
    expect(listRejectedPosOrders("tenant-a", "cashier-2")).toHaveLength(0);

    clearRejectedPosOrders("tenant-a", "cashier-1");
    expect(listRejectedPosOrders("tenant-a", "cashier-1")).toHaveLength(0);
  });
});

describe("public offline queue", () => {
  it("lists queued store slugs so they can be drained after navigation", () => {
    enqueuePublicOrder("warung-sari", publicOrder());
    enqueuePublicOrder("kopi-lain", publicOrder({ slug: "kopi-lain" }));

    expect(listQueuedPublicOrders("warung-sari")).toHaveLength(1);
    expect(listQueuedPublicSlugs().sort()).toEqual(["kopi-lain", "warung-sari"]);
  });

  it("caps the queue at 20 orders per store", () => {
    for (let index = 0; index < 20; index += 1) {
      expect(enqueuePublicOrder("warung-sari", publicOrder()).ok).toBe(true);
    }
    const overflow = enqueuePublicOrder("warung-sari", publicOrder());
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error).toContain("Terlalu banyak pesanan offline");
  });

  it("drops the slug from the drain list after the last order syncs", () => {
    const order = publicOrder();
    enqueuePublicOrder("warung-sari", order);
    removeQueuedPublicOrder("warung-sari", order.id);

    expect(listQueuedPublicOrders("warung-sari")).toHaveLength(0);
    expect(listQueuedPublicSlugs()).toEqual([]);
  });

  it("keeps the five latest synced order links for later tracking", () => {
    for (let index = 1; index <= 6; index += 1) {
      recordSyncedPublicOrder("warung-sari", {
        ref: `OFF-${index}`,
        orderNumber: `ORD-${index}`,
        token: `token-${index}`,
      });
    }
    const rows = listSyncedPublicOrders("warung-sari");
    expect(rows).toHaveLength(5);
    expect(rows[0]?.token).toBe("token-2");
    expect(rows.at(-1)?.token).toBe("token-6");

    recordSyncedPublicOrder("warung-sari", {
      ref: "OFF-6",
      orderNumber: "ORD-6",
      token: "token-6",
    });
    expect(listSyncedPublicOrders("warung-sari")).toHaveLength(5);
  });

  it("preserves the cash confirmation token on synced public orders", () => {
    const synced: SyncedPublicOrder = {
      ref: "OFF-CASH",
      orderNumber: "ORD-CASH",
      token: "public-token",
      cashToken: "cash-token-value",
      syncedAt: "2026-06-15T00:00:00.000Z",
    };
    recordSyncedPublicOrder("warung-sari", synced);

    const rows = listSyncedPublicOrders("warung-sari");
    expect(rows.at(-1)?.cashToken).toBe("cash-token-value");
  });

  it("scopes synced receipts to their store", () => {
    recordSyncedPublicOrder("warung-sari", {
      ref: "OFF-1",
      orderNumber: "ORD-1",
      token: "token-1",
    });
    expect(listSyncedPublicOrders("kopi-lain")).toHaveLength(0);
  });

  it("can clear synced public receipts", () => {
    recordSyncedPublicOrder("warung-sari", {
      ref: "OFF-1",
      orderNumber: "ORD-1",
      token: "token-1",
    });
    clearSyncedPublicOrders("warung-sari");
    expect(listSyncedPublicOrders("warung-sari")).toHaveLength(0);
  });

  it("keeps a short rejection log per store and can clear it", () => {
    for (let index = 1; index <= 12; index += 1) {
      recordRejectedPublicOrder("warung-sari", {
        id: `order-${index}`,
        ref: `OFF-${index}`,
        reason: "Pesanan offline sudah kedaluwarsa.",
      });
    }
    const rows = listRejectedPublicOrders("warung-sari");
    expect(rows).toHaveLength(10);
    expect(rows[0]?.ref).toBe("OFF-3");
    expect(listRejectedPublicOrders("kopi-lain")).toHaveLength(0);

    clearRejectedPublicOrders("warung-sari");
    expect(listRejectedPublicOrders("warung-sari")).toHaveLength(0);
  });
});
