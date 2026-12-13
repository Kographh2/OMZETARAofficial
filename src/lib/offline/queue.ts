import type { PosOrderInput, PublicOrderInput } from "@/lib/types";

const POS_QUEUE_VERSION = "omzetara.pos-offline.v1";
const POS_SYNCED_VERSION = "omzetara.pos-offline-synced.v1";
const POS_REJECTED_VERSION = "omzetara.pos-offline-rejected.v1";
const PUBLIC_QUEUE_VERSION = "omzetara.public-offline.v1";
const PUBLIC_SYNCED_VERSION = "omzetara.public-offline-synced.v1";
const PUBLIC_REJECTED_VERSION = "omzetara.public-offline-rejected.v1";
export const OFFLINE_QUEUE_EVENT = "omzetara:offline-queue";

export interface QueuedPosOrder {
  id: string;
  queuedAt: string;
  payload: PosOrderInput;
  summary: {
    receiptRef: string;
    customerName: string | null;
    orderType: PosOrderInput["orderType"];
    itemCount: number;
    totalIdr: number;
  };
}

export interface QueuedPublicOrder {
  id: string;
  queuedAt: string;
  slug: string;
  payload: Omit<PublicOrderInput, "slug">;
  summary: {
    receiptRef: string;
    customerName: string;
    itemCount: number;
    totalIdr: number;
  };
}

export interface SyncedPublicOrder {
  ref: string;
  orderNumber: string;
  token: string;
  cashToken?: string;
  syncedAt: string;
}

export interface SyncedPosOrder {
  ref: string;
  orderId: string;
  orderNumber: string;
  replayed: boolean;
  syncedAt: string;
}

export interface RejectedPosOrder {
  id: string;
  ref: string;
  reason: string;
  rejectedAt: string;
}

export interface RejectedPublicOrder {
  id: string;
  ref: string;
  reason: string;
  rejectedAt: string;
}

function posKey(tenantId: string, cashierId: string): string {
  return `${POS_QUEUE_VERSION}:${tenantId}:${cashierId}`;
}

function publicKey(slug: string): string {
  return `${PUBLIC_QUEUE_VERSION}:${slug}`;
}

function readList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function notify(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT));
  }
}

function writeList<T>(key: string, rows: T[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
    notify();
    return true;
  } catch {
    return false;
  }
}

function clearList(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(key);
    notify();
    return true;
  } catch {
    return false;
  }
}

export function localReceiptRef(prefix: "POS" | "OFF"): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()
      : Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${random}`;
}

export function listQueuedPosOrders(tenantId: string, cashierId: string): QueuedPosOrder[] {
  return readList<QueuedPosOrder>(posKey(tenantId, cashierId));
}

export function enqueuePosOrder(
  tenantId: string,
  cashierId: string,
  order: QueuedPosOrder,
): { ok: true } | { ok: false; error: string } {
  const key = posKey(tenantId, cashierId);
  const rows = readList<QueuedPosOrder>(key);
  if (rows.some((row) => row.id === order.id || row.payload.idempotencyKey === order.payload.idempotencyKey)) {
    return { ok: true };
  }
  if (rows.length >= 100) {
    return { ok: false, error: "Antrean offline penuh. Sinkronkan transaksi lama terlebih dahulu." };
  }
  if (!writeList(key, [...rows, order])) {
    return { ok: false, error: "Penyimpanan perangkat penuh. Transaksi belum tersimpan." };
  }
  return { ok: true };
}

export function removeQueuedPosOrder(tenantId: string, cashierId: string, id: string): void {
  const key = posKey(tenantId, cashierId);
  const rows = readList<QueuedPosOrder>(key);
  const next = rows.filter((row) => row.id !== id);
  if (next.length === rows.length) return;
  if (next.length === 0) {
    clearList(key);
    return;
  }
  writeList(key, next);
}

function syncedPosKey(tenantId: string, cashierId: string): string {
  return `${POS_SYNCED_VERSION}:${tenantId}:${cashierId}`;
}

export function listSyncedPosOrders(tenantId: string, cashierId: string): SyncedPosOrder[] {
  return readList<SyncedPosOrder>(syncedPosKey(tenantId, cashierId));
}

export function recordSyncedPosOrder(
  tenantId: string,
  cashierId: string,
  entry: Omit<SyncedPosOrder, "syncedAt">,
): void {
  const key = syncedPosKey(tenantId, cashierId);
  const rows = readList<SyncedPosOrder>(key).filter(
    (row) => row.orderId !== entry.orderId && row.ref !== entry.ref,
  );
  writeList(
    key,
    [...rows, { ...entry, syncedAt: new Date().toISOString() }].slice(-10),
  );
}

export function clearSyncedPosOrders(tenantId: string, cashierId: string): void {
  clearList(syncedPosKey(tenantId, cashierId));
}

function rejectedPosKey(tenantId: string, cashierId: string): string {
  return `${POS_REJECTED_VERSION}:${tenantId}:${cashierId}`;
}

export function listRejectedPosOrders(
  tenantId: string,
  cashierId: string,
): RejectedPosOrder[] {
  return readList<RejectedPosOrder>(rejectedPosKey(tenantId, cashierId));
}

/**
 * Keeps a short audit trail when the server permanently rejects a queued
 * transaction. The queue item is removed, but the cashier must still be able to
 * see that it never reached the server.
 */
export function recordRejectedPosOrder(
  tenantId: string,
  cashierId: string,
  entry: Omit<RejectedPosOrder, "rejectedAt">,
): void {
  const key = rejectedPosKey(tenantId, cashierId);
  const rows = readList<RejectedPosOrder>(key).filter((row) => row.id !== entry.id);
  writeList(
    key,
    [...rows, { ...entry, rejectedAt: new Date().toISOString() }].slice(-20),
  );
}

export function clearRejectedPosOrders(tenantId: string, cashierId: string): void {
  clearList(rejectedPosKey(tenantId, cashierId));
}

export function listQueuedPublicOrders(slug: string): QueuedPublicOrder[] {
  return readList<QueuedPublicOrder>(publicKey(slug));
}

export function listQueuedPublicSlugs(): string[] {
  if (typeof window === "undefined") return [];
  const prefix = `${PUBLIC_QUEUE_VERSION}:`;
  const slugs: string[] = [];
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(prefix)) slugs.push(key.slice(prefix.length));
    }
  } catch {
    return [];
  }
  return slugs;
}

export function enqueuePublicOrder(
  slug: string,
  order: QueuedPublicOrder,
): { ok: true } | { ok: false; error: string } {
  const key = publicKey(slug);
  const rows = readList<QueuedPublicOrder>(key);
  if (rows.some((row) => row.id === order.id || row.payload.idempotencyKey === order.payload.idempotencyKey)) {
    return { ok: true };
  }
  if (rows.length >= 20) {
    return { ok: false, error: "Terlalu banyak pesanan offline tersimpan. Sambungkan internet untuk mengirim." };
  }
  if (!writeList(key, [...rows, order])) {
    return { ok: false, error: "Penyimpanan perangkat penuh. Pesanan belum tersimpan." };
  }
  return { ok: true };
}

export function removeQueuedPublicOrder(slug: string, id: string): void {
  const key = publicKey(slug);
  const rows = readList<QueuedPublicOrder>(key);
  const next = rows.filter((row) => row.id !== id);
  if (next.length === rows.length) return;
  if (next.length === 0) {
    clearList(key);
    return;
  }
  writeList(key, next);
}

function syncedPublicKey(slug: string): string {
  return `${PUBLIC_SYNCED_VERSION}:${slug}`;
}

export function listSyncedPublicOrders(slug: string): SyncedPublicOrder[] {
  return readList<SyncedPublicOrder>(syncedPublicKey(slug));
}

export function recordSyncedPublicOrder(
  slug: string,
  entry: Omit<SyncedPublicOrder, "syncedAt">,
): void {
  const key = syncedPublicKey(slug);
  const rows = readList<SyncedPublicOrder>(key).filter(
    (row) => row.token !== entry.token && row.ref !== entry.ref,
  );
  writeList(
    key,
    [...rows, { ...entry, syncedAt: new Date().toISOString() }].slice(-5),
  );
}

export function clearSyncedPublicOrders(slug: string): void {
  clearList(syncedPublicKey(slug));
}

function rejectedPublicKey(slug: string): string {
  return `${PUBLIC_REJECTED_VERSION}:${slug}`;
}

export function listRejectedPublicOrders(slug: string): RejectedPublicOrder[] {
  return readList<RejectedPublicOrder>(rejectedPublicKey(slug));
}

export function recordRejectedPublicOrder(
  slug: string,
  entry: Omit<RejectedPublicOrder, "rejectedAt">,
): void {
  const key = rejectedPublicKey(slug);
  const rows = readList<RejectedPublicOrder>(key).filter((row) => row.id !== entry.id);
  writeList(
    key,
    [...rows, { ...entry, rejectedAt: new Date().toISOString() }].slice(-10),
  );
}

export function clearRejectedPublicOrders(slug: string): void {
  clearList(rejectedPublicKey(slug));
}
