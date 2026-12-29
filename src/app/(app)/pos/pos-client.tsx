"use client";
import {chime} from "@/components/payment-sound";
import {runQueue} from "@/lib/queue-actions";
import {QueuePanel,useQueue} from "@/components/queue-live";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudOff,
  Minus,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { SALES_TAX_PERCENT, calculateOrderTotals, computeChange } from "@/lib/orders/totals";
import {PayLogo,bankNames} from "@/components/pay-ticket"
import { cn, formatIDR } from "@/lib/utils";
import type { CustomerDisplayState } from "@/lib/customer-display";
import type {
  Branch,
  CartModifierChoice,
  Category,
  OrderType,
  ProductOption,
  ProductOptionValue,
  TenantSettings,
} from "@/lib/types";
import { createPosOrderAction, syncPosOrderAction } from "@/app/(app)/order-actions";
import {
  clearRejectedPosOrders,
  clearSyncedPosOrders,
  enqueuePosOrder,
  listQueuedPosOrders,
  listRejectedPosOrders,
  listSyncedPosOrders,
  localReceiptRef,
  OFFLINE_QUEUE_EVENT,
  recordRejectedPosOrder,
  recordSyncedPosOrder,
  removeQueuedPosOrder,
  type QueuedPosOrder,
  type RejectedPosOrder,
  type SyncedPosOrder,
} from "@/lib/offline/queue";
import { useOnlineStatus } from "@/lib/offline/use-online";
import { PosScannerBridge } from "@/app/(app)/pos/scanner-bridge";
import { PosLocationSync } from "@/app/(app)/pos/pos-location-sync";
import { useCustomerDisplayPublisher } from "@/components/customer-display-publisher";

export interface PosProduct {
  id: string;
  category_id: string | null;
  name: string;
  sku: string | null;
  price_idr: number;
  is_available: boolean;
  category?: { id: string; name: string } | null;
  options?: (ProductOption & { values?: ProductOptionValue[] })[];
}

interface CartLine {
  key: string;
  product: PosProduct;
  quantity: number;
  modifiers: CartModifierChoice[];
}

interface PosClientProps {
  tenantId: string;
  cashierId: string;
  tenantName: string;
  products: PosProduct[];
  categories: Category[];
  branches: Branch[];
  settings: TenantSettings;
  role: "tenant_admin" | "cashier";
  qrisEnabled: boolean;
  vaBranches:string[];care:{va:boolean;qris:boolean};
  qrisBranches: string[];
  qrisNotice: string;
  displayChannels: { branchId: string | null; channelKey: string }[];
  customerDisplayEnabled: boolean;
}

function money(value: number): string {
  return formatIDR(value);
}

function makeKey(productId: string, valueIds: string[]): string {
  return `${productId}:${[...valueIds].sort().join(",")}`;
}

export function PosClient({
  tenantId,
  cashierId,
  tenantName,
  products,
  categories,
  branches,
  settings,
  role,
  vaBranches,care,
  qrisEnabled: configured,
  qrisBranches,
  qrisNotice: notice,
  displayChannels,
  customerDisplayEnabled,
}: PosClientProps) {
  const enabledTypes = [
    settings.allow_dine_in ? { value: "dine_in" as const, label: "Dine-in" } : null,
    settings.allow_takeaway ? { value: "takeaway" as const, label: "Bawa pulang" } : null,
    settings.allow_pickup ? { value: "pickup" as const, label: "Ambil" } : null,
  ].filter(Boolean) as { value: OrderType; label: string }[];

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState<OrderType>(enabledTypes[0]?.value ?? "takeaway");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const vaEnabled=vaBranches.includes(branchId)&&!care.va
  const qrisEnabled = configured && qrisBranches.includes(branchId);
  const qrisNotice = configured && !qrisEnabled ? "QRIS belum aktif untuk cabang ini." : notice;
  const queue=useQueue(tenantId+cashierId+branchId,(action,id)=>runQueue({action,id,branch:branchId||null}));
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [notes, setNotes] = useState("");
  const [discountType, setDiscountType] = useState<"amount" | "percent">("amount");
  const [discountValue, setDiscountValue] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "qris" | "unpaid" | keyof typeof bankNames>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<PosProduct | null>(null);
  const [selectedValues, setSelectedValues] = useState<string[]>([]);
  const [optionError, setOptionError] = useState<string | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());
  const online = useOnlineStatus();
  const [queuedOrders, setQueuedOrders] = useState<QueuedPosOrder[]>([]);
  const [savedOfflineTransaction, setSavedOfflineTransaction] = useState<QueuedPosOrder | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncedOrders, setSyncedOrders] = useState<SyncedPosOrder[]>([]);
  const [rejectedOrders, setRejectedOrders] = useState<RejectedPosOrder[]>([]);
  const syncingRef = useRef(false);

  useEffect(() => {
    function refresh() {
      setQueuedOrders(listQueuedPosOrders(tenantId, cashierId));
      setSyncedOrders(listSyncedPosOrders(tenantId, cashierId));
      setRejectedOrders(listRejectedPosOrders(tenantId, cashierId));
    }
    refresh();
    window.addEventListener(OFFLINE_QUEUE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [tenantId, cashierId]);

  useEffect(() => {
    if (!online) setPaymentMethod("cash");
  }, [online]);

  const syncQueuedOrders = useCallback(async () => {
    if (syncingRef.current || !online) return;
    const rows = listQueuedPosOrders(tenantId, cashierId);
    if (rows.length === 0) return;

    syncingRef.current = true;
    setSyncing(true);
    setSyncMessage(null);
    for (const queued of rows) {
      try {
        const result = await syncPosOrderAction({
          payload: queued.payload,
          offlineQueuedAt: queued.queuedAt,
        });
        if (!result.ok) {
          setSyncMessage(`${queued.summary.receiptRef}: ${result.error}`);
          if (result.code === "expired" || result.code === "invalid") {
            recordRejectedPosOrder(tenantId, cashierId, {
              id: queued.id,
              ref: queued.summary.receiptRef,
              reason: result.error,
            });
            removeQueuedPosOrder(tenantId, cashierId, queued.id);
          }
          continue;
        }
        removeQueuedPosOrder(tenantId, cashierId, queued.id);
        if(result.order.paid&&!result.order.replayed)void chime();
        const synced = {
          ref: queued.summary.receiptRef,
          orderId: result.order.order_id,
          orderNumber: result.order.order_number,
          replayed: result.order.replayed,
        };
        recordSyncedPosOrder(tenantId, cashierId, synced);
        setSyncedOrders(listSyncedPosOrders(tenantId, cashierId));
        if (result.warning) setSyncMessage(result.warning);
      } catch {
        setSyncMessage(`${queued.summary.receiptRef}: koneksi terputus. Antrean tetap tersimpan.`);
        break;
      }
    }
    setQueuedOrders(listQueuedPosOrders(tenantId, cashierId));
    setRejectedOrders(listRejectedPosOrders(tenantId, cashierId));
    syncingRef.current = false;
    setSyncing(false);
  }, [online, tenantId, cashierId]);

  useEffect(() => {
    if (online && queuedOrders.length > 0) void syncQueuedOrders();
  }, [online, queuedOrders.length, syncQueuedOrders]);

  const canDiscount =
    role === "tenant_admin" || settings.cashier_can_discount;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      if (!product.is_available) return false;
      if (categoryId && product.category_id !== categoryId) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        (product.sku ?? "").toLowerCase().includes(term)
      );
    });
  }, [products, search, categoryId]);

  const discount = useMemo(() => {
    const value = Number(discountValue);
    if (!canDiscount || !Number.isFinite(value) || value <= 0) return null;
    return { type: discountType, value };
  }, [canDiscount, discountType, discountValue]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        lines: cart.map((line) => ({
          productId: line.product.id,
          unitPriceIdr: line.product.price_idr,
          quantity: line.quantity,
          modifiers: line.modifiers,
        })),
        discount,
        taxPercent: SALES_TAX_PERCENT,
        serviceChargePercent: settings.service_charge_percent,
        taxInclusive: false,
      }),
    [cart, discount, settings.service_charge_percent],
  );

  const cashNumber = Number(cashReceived);
  const change = Number.isFinite(cashNumber) ? computeChange(cashNumber, totals.totalIdr) : 0;
  const cashInsufficient = paymentMethod === "cash" && cashReceived !== "" && cashNumber < totals.totalIdr;

  const displayState = useMemo<CustomerDisplayState>(
    () => ({
      mode: "cart",
      tenantName,
      orderNumber: null,
      items: cart.map((line) => {
        const unitPriceIdr =
          line.product.price_idr + line.modifiers.reduce((sum, modifier) => sum + modifier.priceDeltaIdr, 0);
        return {
          name: line.product.name,
          quantity: line.quantity,
          unitPriceIdr,
          lineTotalIdr: unitPriceIdr * line.quantity,
          modifiers: line.modifiers.map((modifier) => modifier.valueName),
        };
      }),
      subtotalIdr: totals.subtotalIdr,
      discountIdr: totals.discountIdr,
      taxIdr: totals.taxIdr,
      serviceChargeIdr: totals.serviceChargeIdr,
      platformFeeIdr: totals.platformFeeIdr,
      totalIdr: totals.totalIdr,
      paymentMethod:paymentMethod==="cash"||paymentMethod==="qris"?paymentMethod:"unpaid",
      paymentStatus: null,
      orderStatus: null,
      qrisDataUrl: null,
      message: paymentMethod === "qris" && !qrisEnabled ? qrisNotice : null,
      updatedAt: new Date().toISOString(),
    }),
    [cart, paymentMethod, qrisEnabled, qrisNotice, tenantName, totals],
  );
  const activeDisplayChannelKey = useMemo(() => {
    if (!customerDisplayEnabled) return null;
    const branchDisplay = displayChannels.find((display) => display.branchId === branchId);
    const sharedDisplay = displayChannels.find((display) => display.branchId === null);
    return branchDisplay?.channelKey ?? sharedDisplay?.channelKey ?? null;
  }, [branchId, customerDisplayEnabled, displayChannels]);

  const displayStatus = useCustomerDisplayPublisher(
    activeDisplayChannelKey,
    displayState,
  );

  const selectedProductOptions = useMemo(() => selectedProduct?.options ?? [], [selectedProduct]);
  const selectedModifiers = useMemo(() => {
    if (!selectedProduct) return [];
    const choices: CartModifierChoice[] = [];
    for (const option of selectedProductOptions) {
      for (const value of option.values ?? []) {
        if (selectedValues.includes(value.id)) {
          choices.push({
            optionId: option.id,
            optionName: option.name,
            valueId: value.id,
            valueName: value.name,
            priceDeltaIdr: value.price_delta_idr,
          });
        }
      }
    }
    return choices;
  }, [selectedProduct, selectedProductOptions, selectedValues]);

  const selectedUnitPrice = selectedProduct
    ? Math.max(0, selectedProduct.price_idr + selectedModifiers.reduce((sum, item) => sum + item.priceDeltaIdr, 0))
    : 0;

  function openProduct(product: PosProduct) {
    const options = product.options ?? [];
    if (options.length === 0) {
      addToCart(product, []);
      return;
    }
    setSelectedProduct(product);
    setSelectedValues([]);
    setOptionError(null);
  }

  function addToCart(product: PosProduct, modifiers: CartModifierChoice[]) {
    const key = makeKey(product.id, modifiers.map((modifier) => modifier.valueId));
    setCart((current) => {
      const existing = current.find((line) => line.key === key);
      if (existing) {
        return current.map((line) =>
          line.key === key ? { ...line, quantity: Math.min(100, line.quantity + 1) } : line,
        );
      }
      return [...current, { key, product, quantity: 1, modifiers }];
    });
  }

  function confirmOptions() {
    if (!selectedProduct) return;
    for (const option of selectedProductOptions) {
      const count = (option.values ?? []).filter((value) => selectedValues.includes(value.id)).length;
      if (option.is_required && count < 1) {
        setOptionError(`Pilih ${option.name}.`);
        return;
      }
      if (count > option.max_select) {
        setOptionError(`Maksimal ${option.max_select} pilihan untuk ${option.name}.`);
        return;
      }
    }
    addToCart(selectedProduct, selectedModifiers);
    setSelectedProduct(null);
    setSelectedValues([]);
    setOptionError(null);
  }

  function toggleValue(option: ProductOption & { values?: ProductOptionValue[] }, valueId: string) {
    const idsInOption = (option.values ?? []).map((value) => value.id);
    const currentlySelected = selectedValues.filter((id) => idsInOption.includes(id));
    if (currentlySelected.includes(valueId)) {
      setSelectedValues((current) => current.filter((id) => id !== valueId));
      return;
    }
    if (currentlySelected.length >= option.max_select) {
      setOptionError(`Maksimal ${option.max_select} pilihan untuk ${option.name}.`);
      return;
    }
    setSelectedValues((current) => [...current, valueId]);
    setOptionError(null);
  }

  function setQuantity(key: string, quantity: number) {
    if (quantity <= 0) {
      setCart((current) => current.filter((line) => line.key !== key));
      return;
    }
    setCart((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity: Math.min(100, quantity) } : line)),
    );
  }

  const payload = {
    orderType,
    branchId: branchId || null,
    customerName: customerName.trim() || undefined,
    customerContact: customerContact.trim() || undefined,
    notes: notes.trim() || undefined,
    discount,
    items: cart.map((line) => ({
      productId: line.product.id,
      quantity: line.quantity,
      optionValueIds: line.modifiers.map((modifier) => modifier.valueId),
    })),
    idempotencyKey: idempotencyKey.current,
    payment: {
      method: paymentMethod,
      cashReceivedIdr:
        paymentMethod === "cash" && cashReceived ? Math.round(Number(cashReceived)) : undefined,
    },
  };

  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const canSubmit =
    cart.length > 0 &&
    !cashInsufficient &&
    !(paymentMethod in bankNames&&!vaEnabled)&&
    !(paymentMethod === "qris" && (!qrisEnabled || !online)) &&
    enabledTypes.length > 0 &&
    (online || paymentMethod === "cash");

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!canSubmit) {
      event.preventDefault();
      return;
    }
    if (online) return;

    event.preventDefault();
    if (paymentMethod !== "cash") {
      setSyncMessage("QRIS tidak tersedia saat offline. Pilih pembayaran tunai.");
      return;
    }

    const queuedAt = new Date().toISOString();
    const entry: QueuedPosOrder = {
      id: idempotencyKey.current,
      queuedAt,
      payload: {
        ...payload,
        payment: {
          method: "cash",
          cashReceivedIdr: payload.payment.cashReceivedIdr,
        },
      },
      summary: {
        receiptRef: localReceiptRef("POS"),
        customerName: customerName.trim() || null,
        orderType,
        itemCount,
        totalIdr: totals.totalIdr,
      },
    };
    const queued = enqueuePosOrder(tenantId, cashierId, entry);
    if (!queued.ok) {
      setSyncMessage(queued.error);
      return;
    }

    setSavedOfflineTransaction(entry);
    setCart([]);
    setCashReceived("");
    setCustomerName("");
    setCustomerContact("");
    setNotes("");
    setDiscountValue("");
    setSyncMessage(null);
    setPaymentMethod("cash");
    idempotencyKey.current = crypto.randomUUID();
  }

  return (
    <div>
      <QueuePanel queue={queue} screenUrl={"/display/antrean?branch="+encodeURIComponent(branchId)} />
      {!online || queuedOrders.length > 0 || syncedOrders.length > 0 || rejectedOrders.length > 0 || syncMessage ? (
        <div className="mb-3 rounded border border-line bg-white px-3 py-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                {!online ? <CloudOff className="h-3.5 w-3.5 text-warning" /> : <CheckCircle2 className="h-3.5 w-3.5 text-positive" />}
                {!online
                  ? "Mode offline — transaksi tunai disimpan lokal"
                  : queuedOrders.length > 0
                    ? "Sinkronisasi transaksi offline"
                    : "Transaksi offline terkirim"}
              </p>
              <p className="mt-0.5 text-2xs leading-5 text-muted">
                {!online
                  ? "QRIS tidak tersedia. Transaksi tunai tetap dapat disimpan dan akan dikirim otomatis setelah koneksi kembali."
                  : queuedOrders.length > 0
                    ? "Transaksi yang tersimpan di perangkat akan dikirim ke server. Pembayaran tunai baru tercatat lunas setelah sinkronisasi berhasil."
                    : "Transaksi offline sudah tercatat di server. Buka detail pesanan untuk memeriksa atau mencetak struk."}
              </p>
            </div>
            {online && queuedOrders.length > 0 ? (
              <button
                type="button"
                onClick={() => void syncQueuedOrders()}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded border border-line bg-white px-2.5 py-1.5 text-2xs font-medium text-ink disabled:opacity-60"
              >
                <RefreshCw className={cn("h-3 w-3", syncing && "animate-spin")} />
                {syncing ? "Mengirim…" : "Sinkronkan sekarang"}
              </button>
            ) : null}
          </div>
          {queuedOrders.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-line pt-2">
              {queuedOrders.map((queued) => (
                <li key={queued.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-2xs">
                  <span className="font-mono font-medium text-ink">{queued.summary.receiptRef}</span>
                  <span className="flex flex-wrap items-center gap-2 text-muted">
                    <span>
                      {queued.summary.customerName || "Tanpa nama"} · {queued.summary.itemCount} item ·{" "}
                      {money(queued.summary.totalIdr)} · tunai
                    </span>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Hapus transaksi ${queued.summary.receiptRef} dari antrean? Transaksi ini tidak akan tercatat di server.`,
                          )
                        ) {
                          return;
                        }
                        removeQueuedPosOrder(tenantId, cashierId, queued.id);
                        setQueuedOrders(listQueuedPosOrders(tenantId, cashierId));
                      }}
                      className="rounded border border-line px-1.5 py-0.5 text-2xs text-danger hover:bg-dangerSoft disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Hapus
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {rejectedOrders.length > 0 ? (
            <div className="mt-2 border-t border-line pt-2">
              <p className="text-2xs font-semibold text-danger">Antrean ditolak server</p>
              <ul className="mt-1 space-y-1">
                {rejectedOrders.slice(-3).map((rejected) => (
                  <li key={rejected.id} className="text-2xs leading-4 text-danger">
                    {rejected.ref}: {rejected.reason}
                  </li>
                ))}
              </ul>
              {rejectedOrders.length > 3 ? (
                <p className="mt-0.5 text-2xs text-muted">
                  {rejectedOrders.length - 3} penolakan lama disembunyikan.
                </p>
              ) : null}
              <div className="mt-1 text-right">
                <button
                  type="button"
                  onClick={() => {
                    clearRejectedPosOrders(tenantId, cashierId);
                    setRejectedOrders([]);
                  }}
                  className="text-2xs text-muted underline hover:text-ink"
                >
                  Abaikan
                </button>
              </div>
            </div>
          ) : null}
          {syncedOrders.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-line pt-2">
              {syncedOrders.map((synced) => (
                <li key={`${synced.ref}-${synced.orderNumber}`} className="text-2xs text-positive">
                  <CheckCircle2 className="mr-1 inline h-3 w-3" />
                  {synced.ref} terkirim sebagai{" "}
                  <a href={`/orders/${synced.orderId}`} className="font-medium underline">
                    pesanan {synced.orderNumber}
                  </a>
                  {synced.replayed ? " (sudah pernah tercatat)" : ""}.
                </li>
              ))}
            </ul>
          ) : null}
          {syncedOrders.length > 0 ? (
            <div className="mt-1 text-right">
              <button
                type="button"
                onClick={() => {
                  clearSyncedPosOrders(tenantId, cashierId);
                  setSyncedOrders([]);
                }}
                className="text-2xs text-muted underline hover:text-ink"
              >
                Bersihkan riwayat
              </button>
            </div>
          ) : null}
          {syncMessage ? (
            <p className="mt-2 rounded border border-warning/25 bg-warningSoft px-2 py-1.5 text-2xs leading-4 text-warning">
              {syncMessage}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1fr_390px]">
      <div className="min-w-0">
        {settings.cash_orders_enabled && role === "tenant_admin" && settings.store_latitude === null ? (
          <PosLocationSync />
        ) : null}
        <div className="card-base p-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="input-base pl-8"
                placeholder="Cari produk atau SKU"
                aria-label="Cari produk"
              />
            </div>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="input-base w-auto min-w-[150px]"
              aria-label="Cabang"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
          </div>
          <div className="mt-2">
            <PosScannerBridge
              tenantId={tenantId}
              branchId={branchId}
              products={products}
              onProduct={openProduct}
            />
          </div>
          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
            <button
              type="button"
              onClick={() => setCategoryId("")}
              className={cn(
                "shrink-0 rounded border px-2.5 py-1 text-xs font-medium",
                !categoryId ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-paper",
              )}
            >
              Semua
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setCategoryId(category.id)}
                className={cn(
                  "shrink-0 rounded border px-2.5 py-1 text-xs font-medium",
                  categoryId === category.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-paper",
                )}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((product) => (
            <button
              key={product.id}
              type="button"
              onClick={() => openProduct(product)}
              className="card-base flex min-h-[118px] flex-col justify-between p-3 text-left transition-colors hover:border-ink/30 hover:bg-white"
            >
              <div>
                <p className="line-clamp-2 text-sm font-medium leading-5 text-ink">{product.name}</p>
                <p className="mt-0.5 text-2xs text-muted">{product.category?.name ?? "Tanpa kategori"}</p>
                {product.options && product.options.length > 0 ? (
                  <Badge tone="info" className="mt-1.5">Punya opsi</Badge>
                ) : null}
              </div>
              <p className="mt-2 text-sm font-semibold tabular-nums text-ink">{money(product.price_idr)}</p>
            </button>
          ))}
          {filtered.length === 0 ? (
            <div className="col-span-full rounded border border-dashed border-line bg-white px-4 py-10 text-center">
              <ShoppingBag className="mx-auto h-5 w-5 text-muted" />
              <p className="mt-2 text-sm font-medium text-ink">Produk tidak ditemukan</p>
              <p className="mt-1 text-xs text-muted">Ubah pencarian, kategori, atau tambahkan produk terlebih dahulu.</p>
            </div>
          ) : null}
        </div>
      </div>

      <aside className="xl:sticky xl:top-4 xl:h-fit">
        <div className="card-base">
          <div className="flex items-center justify-between border-b border-line px-3.5 py-3">
            <h2 className="text-sm font-semibold text-ink">Pesanan saat ini</h2>
            <Badge tone={cart.length ? "ink" : "neutral"}>{cart.reduce((sum, line) => sum + line.quantity, 0)} item</Badge>
          </div>

          <div className="max-h-[280px] overflow-y-auto">
            {cart.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <ShoppingBag className="mx-auto h-5 w-5 text-muted" />
                <p className="mt-2 text-sm text-muted">Pilih produk untuk memulai.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {cart.map((line) => (
                  <li key={line.key} className="px-3.5 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium leading-5 text-ink">{line.product.name}</p>
                        {line.modifiers.length > 0 ? (
                          <p className="text-2xs leading-4 text-muted">
                            {line.modifiers.map((modifier) => modifier.valueName).join(", ")}
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-xs tabular-nums text-muted">
                          {money(
                            (line.product.price_idr +
                              line.modifiers.reduce((sum, modifier) => sum + modifier.priceDeltaIdr, 0)) *
                              line.quantity,
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity - 1)}
                          className="rounded border border-line p-1 text-ink hover:bg-paper"
                          aria-label={`Kurangi ${line.product.name}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs tabular-nums">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity + 1)}
                          className="rounded border border-line p-1 text-ink hover:bg-paper"
                          aria-label={`Tambah ${line.product.name}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, 0)}
                          className="ml-1 rounded p-1 text-muted hover:text-danger"
                          aria-label={`Hapus ${line.product.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form action={createPosOrderAction} onSubmit={handleFormSubmit} className="border-t border-line">
            <input type="hidden" name="payload" value={JSON.stringify(payload)} />
            <div className="space-y-3 px-3.5 py-3">
              <div>
                <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted">Jenis pesanan</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {enabledTypes.map((type) => (
                    <button
                      key={type.value}
                      type="button"
                      onClick={() => setOrderType(type.value)}
                      className={cn(
                        "rounded border px-2 py-1.5 text-xs font-medium",
                        orderType === type.value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-paper",
                      )}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Nama pelanggan (opsional)"
                  className="input-base col-span-2"
                  aria-label="Nama pelanggan"
                />
                <input
                  value={customerContact}
                  onChange={(event) => setCustomerContact(event.target.value)}
                  placeholder="No. HP (opsional)"
                  className="input-base col-span-2"
                  aria-label="Kontak pelanggan"
                />
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Catatan pesanan"
                  rows={2}
                  className="input-base col-span-2 resize-none"
                  aria-label="Catatan pesanan"
                />
              </div>

              {canDiscount ? (
                <div className="flex gap-1.5">
                  <select
                    value={discountType}
                    onChange={(event) => setDiscountType(event.target.value as "amount" | "percent")}
                    className="input-base w-24"
                    aria-label="Jenis diskon"
                  >
                    <option value="amount">Rp</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    value={discountValue}
                    onChange={(event) => setDiscountValue(event.target.value)}
                    type="number"
                    min={0}
                    step={discountType === "percent" ? "0.01" : "1"}
                    placeholder={discountType === "percent" ? "Diskon %" : "Diskon Rp"}
                    className="input-base"
                    aria-label="Nilai diskon"
                  />
                </div>
              ) : null}

              <div className="space-y-1 border-t border-line pt-2.5 text-xs">
                <div className="flex justify-between text-muted"><span>Subtotal</span><span className="tabular-nums">{money(totals.subtotalIdr)}</span></div>
                {totals.discountIdr > 0 ? (
                  <div className="flex justify-between text-muted"><span>Diskon</span><span className="tabular-nums">−{money(totals.discountIdr)}</span></div>
                ) : null}
                {totals.serviceChargeIdr > 0 ? (
                  <div className="flex justify-between text-muted"><span>Service</span><span className="tabular-nums">{money(totals.serviceChargeIdr)}</span></div>
                ) : null}
                {totals.taxIdr > 0 ? (
                  <div className="flex justify-between text-muted"><span>Pajak (1%)</span><span className="tabular-nums">{money(totals.taxIdr)}</span></div>
                ) : null}
                {totals.platformFeeIdr > 0 ? (
                  <div className="flex justify-between text-muted"><span>Biaya platform</span><span className="tabular-nums">{money(totals.platformFeeIdr)}</span></div>
                ) : null}
                <div className="flex justify-between border-t border-line pt-1.5 text-sm font-semibold text-ink">
                  <span>Total</span><span className="tabular-nums">{money(totals.totalIdr)}</span>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted">Pembayaran</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { value: "cash", label: "Tunai" },
                    { value: "qris", label: "QRIS" },
                    { value: "unpaid", label: "Belum bayar" },
                  ] as const).map((method) => (
                    <button
                      key={method.value}
                      type="button"
                      onClick={() => setPaymentMethod(method.value)}
                      disabled={
                        (method.value === "qris" && (!qrisEnabled || !online)) ||
                        (method.value === "unpaid" && !online)
                      }
                      className={cn(
                        "rounded border px-1.5 py-1.5 text-xs font-medium",
                        paymentMethod === method.value
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-white text-ink hover:bg-paper",
                        (method.value === "qris" && (!qrisEnabled || !online)) ||
                          (method.value === "unpaid" && !online)
                          ? "cursor-not-allowed border-line bg-paper text-muted opacity-70"
                          : "",
                      )}
                    >
                      {method.value==="qris"?<span className="inline-block rounded bg-white px-1"><PayLogo code="QRIS"/></span>:method.label}
                    </button>
                  ))}
                </div>
                {care.qris&&<p className="mt-1 text-xs text-amber-800">QRIS sedang dalam perbaikan.</p>}
                {(vaEnabled||care.va)&&<fieldset className="oz-field" disabled={!online||!vaEnabled}><legend>Virtual Account{care.va?" · Sedang dalam perbaikan":""}</legend><div className="oz-options">{(Object.keys(bankNames) as (keyof typeof bankNames)[]).map(code=><button key={code} type="button" aria-pressed={paymentMethod===code} onClick={()=>setPaymentMethod(code)}><PayLogo code={code}/></button>)}</div></fieldset>}
                {!online ? (
                  <p className="mt-1 flex items-start gap-1 rounded border border-warning/25 bg-warningSoft px-2 py-1.5 text-2xs leading-4 text-warning">
                    <WifiOff className="mt-0.5 h-3 w-3 shrink-0" />
                    Offline: hanya transaksi tunai. Transaksi disimpan di perangkat dan dikirim otomatis saat online.
                  </p>
                ) : paymentMethod === "qris" ? (
                  <p className="mt-1 text-2xs leading-4 text-muted">{qrisNotice}</p>
                ) : null}
                {paymentMethod === "cash" ? (
                  <div className="mt-2">
                    <input
                      value={cashReceived}
                      onChange={(event) => setCashReceived(event.target.value)}
                      type="number"
                      min={0}
                      placeholder="Uang diterima"
                      className="input-base"
                      aria-label="Uang tunai diterima"
                    />
                    {cashReceived ? (
                      <p className={cn("mt-1 text-2xs", cashInsufficient ? "text-danger" : "text-muted")}>
                        {cashInsufficient ? "Uang diterima kurang dari total." : `Kembalian ${money(change)}`}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="border-t border-line p-3">
              <SubmitButton
                className="w-full"
                size="lg"
                disabled={!canSubmit}
                pendingLabel={online ? "Memproses transaksi…" : "Menyimpan…"}
              >
                {online ? "Simpan transaksi" : "Simpan transaksi offline"} · {money(totals.totalIdr)}
              </SubmitButton>
              <p className="mt-1.5 text-center text-2xs leading-4 text-muted">
                {!online
                  ? "Transaksi tunai tersimpan lokal. Pembayaran baru tercatat lunas setelah sinkronisasi berhasil."
                  : paymentMethod === "cash"
                    ? "Tunai langsung dicatat lunas setelah transaksi disimpan."
                    : paymentMethod === "qris"
                      ? "QRIS tampil di layar pelanggan. Lunas hanya setelah webhook BinderPay terverifikasi."
                      : paymentMethod in bankNames?"Nomor VA akan muncul setelah pesanan tersimpan.":"Pesanan disimpan tanpa pembayaran."}
              </p>
              {customerDisplayEnabled && activeDisplayChannelKey ? (
                <p className="mt-1.5 flex items-center justify-center gap-1 text-center text-2xs leading-4 text-muted">
                  <MonitorSmartphone className="h-3 w-3" />
                  {displayStatus === "connected"
                    ? "Siaran layar pelanggan aktif"
                    : displayStatus === "error"
                      ? "Layar pelanggan gagal terhubung"
                      : displayStatus === "offline"
                        ? "Koneksi layar pelanggan terputus"
                        : "Menghubungkan layar pelanggan…"}
                </p>
              ) : null}
            </div>
          </form>
        </div>
      </aside>
      </div>

      {savedOfflineTransaction ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-ink/40" aria-hidden />
          <div className="relative w-full max-w-sm rounded border border-line bg-white p-4 shadow-panel">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-warningSoft text-warning">
              <CloudOff className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-sm font-semibold text-ink">Transaksi tersimpan offline</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Catat pembayaran tunai secara lokal. Transaksi akan dikirim ke server otomatis setelah
              koneksi kembali; status lunas baru tercatat setelah sinkronisasi berhasil.
            </p>
            <div className="mt-3 rounded border border-line bg-paper px-3 py-2">
              <p className="text-2xs uppercase tracking-wider text-muted">Referensi lokal</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-ink">
                {savedOfflineTransaction.summary.receiptRef}
              </p>
              <p className="mt-1 text-2xs text-muted">
                {savedOfflineTransaction.summary.customerName || "Tanpa nama"} ·{" "}
                {savedOfflineTransaction.summary.itemCount} item ·{" "}
                {money(savedOfflineTransaction.summary.totalIdr)} · tunai
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSavedOfflineTransaction(null)}
              className="mt-4 w-full rounded bg-ink px-4 py-2.5 text-sm font-semibold text-white"
            >
              Mengerti
            </button>
            <p className="mt-2 text-center text-2xs leading-4 text-muted">
              Jangan hapus data peramban atau keluar akun sebelum antrean tersinkron.
            </p>
          </div>
        </div>
      ) : null}

      {selectedProduct ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40"
            aria-label="Tutup pilihan"
            onClick={() => setSelectedProduct(null)}
          />
          <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-lg border border-line bg-white shadow-lift sm:rounded-lg">
            <div className="flex items-start justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">{selectedProduct.name}</h2>
                <p className="mt-0.5 text-xs text-muted">Pilih opsi untuk item ini.</p>
              </div>
              <button type="button" onClick={() => setSelectedProduct(null)} className="rounded p-1 text-muted hover:bg-paper" aria-label="Tutup">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 px-4 py-3">
              {selectedProductOptions.map((option) => (
                <fieldset key={option.id}>
                  <legend className="mb-1.5 text-[13px] font-medium text-ink">
                    {option.name}
                    {option.is_required ? <span className="text-danger"> *</span> : null}
                    <span className="ml-1 text-2xs font-normal text-muted">
                      {option.max_select > 1 ? `pilih hingga ${option.max_select}` : "pilih satu"}
                    </span>
                  </legend>
                  <div className="space-y-1.5">
                    {(option.values ?? []).map((value) => {
                      const checked = selectedValues.includes(value.id);
                      return (
                        <label
                          key={value.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-2 text-sm",
                            checked ? "border-ink bg-paper" : "border-line hover:bg-paper/70",
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type={option.max_select > 1 ? "checkbox" : "radio"}
                              name={`option-${option.id}`}
                              checked={checked}
                              onChange={() => toggleValue(option, value.id)}
                              className="h-3.5 w-3.5 text-accent"
                            />
                            {value.name}
                          </span>
                          {value.price_delta_idr !== 0 ? (
                            <span className="text-xs tabular-nums text-muted">
                              {value.price_delta_idr > 0 ? "+" : "−"}{money(Math.abs(value.price_delta_idr))}
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              {optionError ? <p className="text-xs text-danger">{optionError}</p> : null}
            </div>
            <div className="border-t border-line p-4">
              <Button type="button" className="w-full" onClick={confirmOptions}>
                Tambah · {money(selectedUnitPrice)}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
