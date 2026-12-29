"use client";
import {PayLogo,bankNames} from "@/components/pay-ticket"
import {CustomerPoints} from "@/components/customer-points";
import {OrderLayer} from "./order-layer";

// Browser lama dapat menyediakan getRandomValues tanpa randomUUID.
function orderKey(){
 if(typeof crypto.randomUUID==="function")return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 return Array.from(bytes,(v,i)=>([4,6,8,10].includes(i)?"-":"")+v.toString(16).padStart(2,"0")).join("");
}
import {useSettlement} from "@/components/holiday-notice";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock,
  CloudOff,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { distanceMeters } from "@/lib/geo";
import {
  describeLocationError,
  getGeolocationPermissionState,
  getCurrentPositionWithFallback,
  isFreshLocation,
  isGeolocationAvailable,
} from "@/lib/location-client";
import { LocationGuide } from "@/components/location-guide";
import { SALES_TAX_PERCENT, calculateOrderTotals } from "@/lib/orders/totals";
import {
  clearRejectedPublicOrders,
  clearSyncedPublicOrders,
  enqueuePublicOrder,
  listQueuedPublicOrders,
  listRejectedPublicOrders,
  listSyncedPublicOrders,
  localReceiptRef,
  OFFLINE_QUEUE_EVENT,
  recordRejectedPublicOrder,
  recordSyncedPublicOrder,
  removeQueuedPublicOrder,
  type QueuedPublicOrder,
  type RejectedPublicOrder,
  type SyncedPublicOrder,
} from "@/lib/offline/queue";
import { useOnlineStatus } from "@/lib/offline/use-online";
import { cn, formatIDR } from "@/lib/utils";
import type {
  CartModifierChoice,
  CashLocationInput,
  Category,
  OrderType,
  PublicOrderInput,
  PublicPaymentMethod,
  OrderTotals,
} from "@/lib/types";
import type { PublicProduct, PublicProductOption, PublicStore } from "@/lib/storefront";
import { submitPublicOrderAction, submitQueuedPublicOrderAction } from "./actions";
import { OrderSubmitOverlay } from "./order-submit-overlay";

interface PublicLine {
  key: string;
  product: PublicProduct;
  quantity: number;
  modifiers: CartModifierChoice[];
}

function modifiersKey(productId: string, valueIds: string[]): string {
  return `${productId}:${[...valueIds].sort().join(",")}`;
}

interface CartPanelProps {
  paused:boolean;
  store: PublicStore;
  cart: PublicLine[];
  itemCount: number;
  totals: OrderTotals;
  payload: Omit<PublicOrderInput, "slug">;
  orderType: OrderType;
  onOrderTypeChange: (value: OrderType) => void;
  paymentMethod: PublicPaymentMethod;
  onChoosePayment: (method: PublicPaymentMethod) => void;
  online: boolean;
  cashEligible: boolean;
  locationDistance: number | null;
  cashUnavailableReason: string | null;
  cashConfigured: boolean;
  onOpenLocation: () => void;
  customerName: string;
  onCustomerNameChange: (value: string) => void;
  customerContact: string;
  onCustomerContactChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  showErrors: boolean;
  orderingOpen: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onQuantityChange: (key: string, quantity: number) => void;
}

// Kept outside PublicOrderClient on purpose: a component declared inside the
// parent gets a new identity each render, which remounts the form and drops
// focus/keyboard state on every keystroke.
function CartPanel({
  paused,
  store,
  cart,
  itemCount,
  totals,
  payload,
  orderType,
  onOrderTypeChange,
  paymentMethod,
  onChoosePayment,
  online,
  cashEligible,
  locationDistance,
  cashUnavailableReason,
  cashConfigured,
  onOpenLocation,
  customerName,
  onCustomerNameChange,
  customerContact,
  onCustomerContactChange,
  notes,
  onNotesChange,
  showErrors,
  orderingOpen,
  onSubmit,
  onQuantityChange,
}: CartPanelProps) {
  const [editingMethod,editMethod]=useState(true)
  const choose=(method:PublicPaymentMethod)=>{onChoosePayment(method);editMethod(false)}
  const orderTypes = [
    store.settings.allow_dine_in ? { value: "dine_in" as const, label: "Makan di tempat" } : null,
    store.settings.allow_takeaway ? { value: "takeaway" as const, label: "Bawa pulang" } : null,
    store.settings.allow_pickup ? { value: "pickup" as const, label: "Ambil sendiri" } : null,
  ].filter(Boolean) as { value: OrderType; label: string }[];

  return (
    <form action={submitPublicOrderAction} onSubmit={onSubmit} className="flex h-full min-h-0 flex-col overflow-hidden">
      <input type="hidden" name="slug" value={store.tenant.slug} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <OrderSubmitOverlay />
      <div data-order-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{WebkitOverflowScrolling:"touch"}}>
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Pesanan Anda</h2>
          <p className="mt-0.5 text-2xs text-muted">{itemCount} item · {store.tenant.name}</p>
        </div>

        {cart.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <ShoppingBag className="mx-auto h-6 w-6 text-muted" />
            <p className="mt-2 text-sm text-muted">Keranjang masih kosong.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {cart.map((line) => (
              <li key={line.key} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{line.product.name}</p>
                    {line.modifiers.length > 0 ? (
                      <p className="mt-0.5 text-2xs leading-4 text-muted">{line.modifiers.map((modifier) => modifier.valueName).join(", ")}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs tabular-nums text-muted">
                      {formatIDR((line.product.price_idr + line.modifiers.reduce((sum, modifier) => sum + modifier.priceDeltaIdr, 0)) * line.quantity)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => onQuantityChange(line.key, line.quantity - 1)} className="rounded border border-line p-1" aria-label="Kurangi">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-xs tabular-nums">{line.quantity}</span>
                    <button type="button" onClick={() => onQuantityChange(line.key, line.quantity + 1)} className="rounded border border-line p-1" aria-label="Tambah">
                      <Plus className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => onQuantityChange(line.key, 0)} className="ml-1 rounded p-1 text-muted" aria-label="Hapus">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 border-t border-line px-4 py-3">
          <div>
            <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted">Jenis pesanan</p>
            <div className="grid grid-cols-3 gap-1.5">
              {orderTypes.map((type) => (
                <button key={type.value} type="button" onClick={() => onOrderTypeChange(type.value)} className={cn("rounded border px-1.5 py-1.5 text-2xs font-medium", orderType === type.value ? "store-chip-active border-transparent" : "border-line bg-white text-ink")}>
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted">Pembayaran</p>
            {!editingMethod&&online?<div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
              {paymentMethod==="cash"?"Tunai":paymentMethod in bankNames?<span className="flex items-center gap-1"><PayLogo code={paymentMethod}/> VA</span>:<span className="flex items-center gap-1"><PayLogo code="QRIS"/>{paymentMethod==="counter_qris"?"di kasir":""}</span>}
              <button type="button" className="text-xs font-semibold text-blue-700" onClick={()=>editMethod(true)}>Ganti metode</button></div>:<>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => choose("qris")}
                disabled={paused || !store.qrisAvailable || !online}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded border px-2 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50",
                  paymentMethod === "qris"
                    ? "border-blue-600 bg-blue-50"
                    : "border-line bg-white text-ink",
                )}
              >
                <PayLogo code="QRIS"/>
              </button>
              <button
                type="button"
                onClick={() => choose("cash")}
                disabled={!store.settings.cash_orders_enabled}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded border px-2 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50",
                  paymentMethod === "cash"
                    ? "store-chip-active border-transparent"
                    : "border-line bg-white text-ink",
                )}
              >
                <Banknote className="h-3.5 w-3.5" /> {paused?"Tunai di kasir":"Tunai"}
              </button>
            </div>
            {store.care?.qris&&<p className="mt-2 text-xs text-amber-800">QRIS sedang dalam perbaikan.</p>}
            {(store.vaAvailable||store.care?.va)&&<fieldset className="oz-field" disabled={!online||!store.vaAvailable}><legend>Virtual Account{store.care?.va?" · Sedang dalam perbaikan":""}</legend>
            <div className="oz-options">{Object.keys(bankNames).map(b=><button type="button" key={b} aria-pressed={paymentMethod===b} onClick={()=>choose(b as PublicPaymentMethod)}><PayLogo code={b}/></button>)}</div></fieldset>}
            {paused&&!store.care?.qris&&<>
              {store.qrisAvailable&&<button type="button" disabled={!online} aria-pressed={paymentMethod==="counter_qris"} onClick={()=>choose("counter_qris")} className={cn("mt-2 flex w-full items-center justify-center gap-2 rounded border px-2 py-2 text-xs font-medium disabled:opacity-50",paymentMethod==="counter_qris"?"store-chip-active border-transparent":"border-line bg-white text-ink")}><QrCode className="h-4 w-4"/>QRIS di kasir</button>}
              <p role="status" className="mt-2 rounded border-l-2 border-red-600 bg-red-50 px-3 py-2 text-xs leading-5 text-red-900">QRIS online dijeda karena perubahan jadwal pencairan selama libur Natal dan Tahun Baru. {store.qrisAvailable?"Tunjukkan nomor pesanan di kasir untuk memindai QRIS.":store.settings.cash_orders_enabled?"Pilih pembayaran tunai di kasir.":"Silakan pesan langsung di kasir."}</p>
            </>}
            </>}
            {!online ? (
              <p className="mt-1.5 flex items-start gap-1 rounded border border-warning/25 bg-warningSoft px-2 py-1.5 text-2xs leading-4 text-warning">
                <WifiOff className="mt-0.5 h-3 w-3 shrink-0" />
                QRIS tidak tersedia saat offline. Pesanan tunai disimpan di perangkat dan dikirim setelah koneksi kembali.
              </p>
            ) : !paused && !store.care?.qris && !store.vaAvailable && !store.qrisAvailable && store.settings.cash_orders_enabled ? (
              <p className="mt-1.5 text-2xs leading-4 text-muted">QRIS belum tersedia. Pembayaran tunai dapat dipilih bila lokasi terverifikasi.</p>
            ) : null}
            {!paused && online && paymentMethod === "qris" && store.qrisAvailable ? (
              <p className="mt-1.5 text-2xs leading-4 text-muted">QRIS dapat dipindai dari mana saja. Status lunas mengikuti konfirmasi BinderPay.</p>
            ) : null}
            {paymentMethod === "cash" ? (
              cashEligible && locationDistance !== null ? (
                <p className="mt-1.5 flex items-center gap-1 text-2xs leading-4 text-positive">
                  <MapPin className="h-3.5 w-3.5 shrink-0" /> Lokasi terverifikasi · {locationDistance} m dari toko.
                </p>
              ) : cashUnavailableReason ? (
                <div className="mt-1.5 rounded border border-warning/25 bg-warningSoft px-2 py-1.5 text-2xs leading-4 text-warning">
                  <p>{cashUnavailableReason}</p>
                  {cashConfigured ? (
                    <button type="button" onClick={onOpenLocation} className="mt-1 inline-flex items-center gap-1 font-semibold underline">
                      <LocateFixed className="h-3.5 w-3.5" /> Periksa lokasi
                    </button>
                  ) : null}
                </div>
              ) : null
            ) : null}
          </div>

          <div>
            <label htmlFor="customerName" className="mb-1 block text-2xs font-medium text-ink">
              Nama {store.settings.customer_name_required ? <span className="text-danger">*</span> : null}
            </label>
            <input id="customerName" value={customerName} onChange={(event) => onCustomerNameChange(event.target.value)} required maxLength={80} className="input-base h-9 text-sm" placeholder="Nama untuk pesanan" />
            {showErrors && store.settings.customer_name_required && !customerName.trim() ? <p className="mt-0.5 text-2xs text-danger">Nama wajib diisi.</p> : null}
          </div>
          <div>
            <label htmlFor="customerContact" className="mb-1 block text-2xs font-medium text-ink">
              No. HP / WhatsApp {store.settings.customer_phone_required ? <span className="text-danger">*</span> : <span className="font-normal text-muted">(opsional)</span>}
            </label>
            <input id="customerContact" value={customerContact} onChange={(event) => onCustomerContactChange(event.target.value)} required={store.settings.customer_phone_required} maxLength={80} className="input-base h-9 text-sm" placeholder="08xx" inputMode="tel" />
            {showErrors && store.settings.customer_phone_required && !customerContact.trim() ? <p className="mt-0.5 text-2xs text-danger">Nomor wajib diisi.</p> : null}
          </div>
          {store.settings.customer_notes_enabled ? (
            <div>
              <label htmlFor="notes" className="mb-1 block text-2xs font-medium text-ink">Catatan <span className="font-normal text-muted">(opsional)</span></label>
              <textarea id="notes" value={notes} onChange={(event) => onNotesChange(event.target.value)} rows={2} maxLength={300} className="input-base resize-none text-sm" placeholder="Contoh: tanpa es, saus terpisah" />
            </div>
          ) : null}

          <div className="space-y-1 border-t border-line pt-2 text-xs">
            <div className="flex justify-between text-muted"><span>Subtotal</span><span className="tabular-nums">{formatIDR(totals.subtotalIdr)}</span></div>
            {totals.serviceChargeIdr > 0 ? <div className="flex justify-between text-muted"><span>Service</span><span className="tabular-nums">{formatIDR(totals.serviceChargeIdr)}</span></div> : null}
            {totals.taxIdr > 0 ? <div className="flex justify-between text-muted"><span>Pajak (1%)</span><span className="tabular-nums">{formatIDR(totals.taxIdr)}</span></div> : null}
            {totals.platformFeeIdr > 0 ? <div className="flex justify-between text-muted"><span>Biaya platform</span><span className="tabular-nums">{formatIDR(totals.platformFeeIdr)}</span></div> : null}
            <div className="flex justify-between border-t border-line pt-1.5 text-sm font-semibold text-ink"><span>Total</span><span className="tabular-nums">{formatIDR(totals.totalIdr)}</span></div>
          </div>
          {totals.subtotalIdr > 0 && totals.subtotalIdr < store.settings.min_order_idr ? (
            <p className="rounded border border-warning/25 bg-warningSoft px-2 py-1.5 text-2xs leading-4 text-warning">
              Minimum pesanan {formatIDR(store.settings.min_order_idr)}.
            </p>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-white p-3" style={{paddingBottom:"max(12px, env(safe-area-inset-bottom))"}}>
        <SubmitButton
          className="w-full store-button border-transparent"
          size="lg"
          disabled={!orderingOpen}
          pendingLabel={online ? "Mengirim pesanan…" : "Menyimpan…"}
        >
          {online
            ? `Kirim pesanan · ${formatIDR(totals.totalIdr)}`
            : `Simpan pesanan offline · ${formatIDR(totals.totalIdr)}`}
        </SubmitButton>
        <p className="mt-1.5 text-center text-2xs leading-4 text-muted">
          {!online
            ? "Pesanan offline memakai pembayaran tunai. Pembayaran tetap dikonfirmasi kasir setelah pesanan diterima."
            : ["PERMATA","BRI","MANDIRI","BNI","BNC"].includes(paymentMethod)?"Nomor VA dan biaya bank tampil setelah pesanan dibuat.": paymentMethod === "qris"
              ? "Pesanan baru dianggap lunas setelah pembayaran QRIS terverifikasi."
              : paymentMethod==="counter_qris"?"Pesanan dikirim tanpa pembayaran online. Pindai QRIS di kasir."
              : "Tunai dibayar dan dikonfirmasi di kasir. Tunjukkan kode pesanan setelah dikirim."}
        </p>
      </div>
    </form>
  );
}

export function PublicOrderClient({ store,initialTime }: { store: PublicStore;initialTime:number }) {
  const paused=!!useSettlement(initialTime)?.paused;
  const defaultPayment:PublicPaymentMethod=store.qrisAvailable?(paused?"counter_qris":"qris"):"cash";
  const { settings } = store;
  const enabledTypes = [
    settings.allow_dine_in ? { value: "dine_in" as const, label: "Makan di tempat" } : null,
    settings.allow_takeaway ? { value: "takeaway" as const, label: "Bawa pulang" } : null,
    settings.allow_pickup ? { value: "pickup" as const, label: "Ambil sendiri" } : null,
  ].filter(Boolean) as { value: OrderType; label: string }[];

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cart, setCart] = useState<PublicLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>(enabledTypes[0]?.value ?? "takeaway");
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);
  const [selectedValues, setSelectedValues] = useState<string[]>([]);
  const [optionError, setOptionError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const idempotencyKey = useRef("");
  if(!idempotencyKey.current)idempotencyKey.current=orderKey();
  const storeHasLocation =
    settings.store_latitude !== null && settings.store_longitude !== null;
  const cashConfigured = settings.cash_orders_enabled && storeHasLocation;
  const [paymentMethod, setPaymentMethod] = useState<PublicPaymentMethod>(
    defaultPayment,
  );
  const [location, setLocation] = useState<CashLocationInput | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "requesting" | "ready" | "denied" | "error" | "unsupported"
  >("idle");
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [locationPromptOpen, setLocationPromptOpen] = useState(cashConfigured && !paused);
  const online = useOnlineStatus();
  const [queuedOrders, setQueuedOrders] = useState<QueuedPublicOrder[]>([]);
  const [savedOrder, setSavedOrder] = useState<QueuedPublicOrder | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncedOrders, setSyncedOrders] = useState<SyncedPublicOrder[]>([]);
  const [rejectedOrders, setRejectedOrders] = useState<RejectedPublicOrder[]>([]);
  const syncingRef = useRef(false);

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return store.products.filter((product) => {
      if (!product.is_available) return false;
      if (categoryId && product.category_id !== categoryId) return false;
      if (!term) return true;
      return product.name.toLowerCase().includes(term) || (product.description ?? "").toLowerCase().includes(term);
    });
  }, [store.products, search, categoryId]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        lines: cart.map((line) => ({
          productId: line.product.id,
          unitPriceIdr: line.product.price_idr,
          quantity: line.quantity,
          modifiers: line.modifiers,
        })),
        taxPercent: SALES_TAX_PERCENT,
        serviceChargePercent: settings.service_charge_percent,
        taxInclusive: false,
      }),
    [cart, settings.service_charge_percent],
  );

  const selectedOptions = useMemo(() => selectedProduct?.options ?? [], [selectedProduct]);
  const selectedModifiers = useMemo(() => {
    if (!selectedProduct) return [];
    const choices: CartModifierChoice[] = [];
    for (const option of selectedOptions) {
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
  }, [selectedProduct, selectedOptions, selectedValues]);

  const selectedPrice = selectedProduct
    ? Math.max(0, selectedProduct.price_idr + selectedModifiers.reduce((sum, modifier) => sum + modifier.priceDeltaIdr, 0))
    : 0;
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const minOrderMissing = totals.subtotalIdr > 0 && totals.subtotalIdr < settings.min_order_idr;
  const nameMissing = !customerName.trim();
  const phoneMissing = settings.customer_phone_required && !customerContact.trim();
  const locationDistance =
    location && storeHasLocation
      ? distanceMeters(
          settings.store_latitude as number,
          settings.store_longitude as number,
          location.latitude,
          location.longitude,
        )
      : null;
  const locationAccurate = Boolean(location && location.accuracyM > 0 && location.accuracyM <= 200);
  const cashEligible =
    cashConfigured &&
    locationStatus === "ready" &&
    locationAccurate &&
    locationDistance !== null &&
    locationDistance <= settings.cash_geofence_radius_m;
  const cashUnavailableReason = !settings.cash_orders_enabled
    ? "Pembayaran tunai online sedang dinonaktifkan toko."
    : !storeHasLocation
      ? "Lokasi toko belum diatur. Pembayaran tunai online belum tersedia."
      : locationStatus === "requesting"
        ? "Sedang memeriksa lokasi Anda."
        : locationStatus === "denied"
          ? "Izin lokasi ditolak. Aktifkan izin lokasi untuk memilih tunai."
          : locationStatus === "unsupported"
            ? "Perangkat ini tidak mendukung pemeriksaan lokasi."
            : locationStatus !== "ready"
              ? "Aktifkan lokasi untuk memeriksa apakah Anda berada di sekitar toko."
              : !locationAccurate
                ? "Akurasi lokasi belum memadai. Coba lagi di area terbuka."
                : locationDistance !== null && locationDistance > settings.cash_geofence_radius_m
                  ? `Anda berada ${locationDistance} m dari toko. Tunai hanya tersedia dalam radius ${settings.cash_geofence_radius_m} m.`
                  : null;
  const selectedPaymentAvailable = online
    ? paymentMethod !== "cash"
      ? ["PERMATA","BRI","MANDIRI","BNI","BNC"].includes(paymentMethod)?Boolean(store.vaAvailable):store.qrisAvailable && (paused?paymentMethod==="counter_qris":paymentMethod==="qris")
      : cashEligible
    : paymentMethod === "cash" && cashEligible;
  const [customerPage,setCustomerPage]=useState(false);
  const storeSlug = store.tenant.slug;
  useEffect(()=>{
    if(online && paymentMethod in bankNames && !store.vaAvailable)setPaymentMethod(defaultPayment)
    if(online && (paymentMethod==="qris"||paymentMethod==="counter_qris")&&paymentMethod!==defaultPayment)setPaymentMethod(defaultPayment)
  },[defaultPayment,online,paymentMethod,store.vaAvailable]);

  useEffect(() => {
    function refresh() {
      setQueuedOrders(listQueuedPublicOrders(storeSlug));
      setSyncedOrders(listSyncedPublicOrders(storeSlug));
      setRejectedOrders(listRejectedPublicOrders(storeSlug));
    }
    refresh();
    window.addEventListener(OFFLINE_QUEUE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [storeSlug]);

  useEffect(() => {
    if (online) return;
    setPaymentMethod("cash");
    if (cashConfigured && !cashEligible) setLocationPromptOpen(true);
  }, [online, cashConfigured, cashEligible]);

  const syncQueuedOrders = useCallback(async () => {
    if (syncingRef.current || !online) return;
    const rows = listQueuedPublicOrders(storeSlug);
    if (rows.length === 0) return;

    syncingRef.current = true;
    setSyncing(true);
    setSyncMessage(null);
    for (const queued of rows) {
      try {
        const result = await submitQueuedPublicOrderAction({
          slug: storeSlug,
          payload: queued.payload,
        });
        if (!result.ok) {
          setSyncMessage(`${queued.summary.receiptRef}: ${result.error}`);
          if (result.code === "expired" || result.code === "invalid") {
            recordRejectedPublicOrder(storeSlug, {
              id: queued.id,
              ref: queued.summary.receiptRef,
              reason: result.error,
            });
            removeQueuedPublicOrder(storeSlug, queued.id);
          }
          continue;
        }
        removeQueuedPublicOrder(storeSlug, queued.id);
        const synced = {
          ref: queued.summary.receiptRef,
          orderNumber: result.order.order_number,
          token: result.order.public_token,
          cashToken: result.cashToken ?? undefined,
        };
        recordSyncedPublicOrder(storeSlug, synced);
        setSyncedOrders(listSyncedPublicOrders(storeSlug));
        if (result.paymentWarning) setSyncMessage(result.paymentWarning);
      } catch {
        setSyncMessage(`${queued.summary.receiptRef}: koneksi terputus. Antrean tetap tersimpan.`);
        break;
      }
    }
    setQueuedOrders(listQueuedPublicOrders(storeSlug));
    setRejectedOrders(listRejectedPublicOrders(storeSlug));
    syncingRef.current = false;
    setSyncing(false);
  }, [online, storeSlug]);

  useEffect(() => {
    if (online && queuedOrders.length > 0) void syncQueuedOrders();
  }, [online, queuedOrders.length, syncQueuedOrders]);

  function openProduct(product: PublicProduct) {
    if (!store.orderingOpen) return;
    if (!product.options || product.options.length === 0) {
      addToCart(product, []);
      return;
    }
    setSelectedProduct(product);
    setSelectedValues([]);
    setOptionError(null);
  }

  function addToCart(product: PublicProduct, modifiers: CartModifierChoice[]) {
    const key = modifiersKey(product.id, modifiers.map((modifier) => modifier.valueId));
    setCart((current) => {
      const existing = current.find((line) => line.key === key);
      if (existing) {
        return current.map((line) => (line.key === key ? { ...line, quantity: Math.min(100, line.quantity + 1) } : line));
      }
      return [...current, { key, product, quantity: 1, modifiers }];
    });
  }

  function confirmOptions() {
    if (!selectedProduct) return;
    for (const option of selectedOptions) {
      const count = (option.values ?? []).filter((value) => selectedValues.includes(value.id)).length;
      if (option.is_required && count === 0) {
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
  }

  function toggleValue(option: PublicProductOption, valueId: string) {
    const optionValueIds = (option.values ?? []).map((value) => value.id);
    const selectedForOption = selectedValues.filter((id) => optionValueIds.includes(id));
    if (selectedForOption.includes(valueId)) {
      setSelectedValues((current) => current.filter((id) => id !== valueId));
      return;
    }
    if (selectedForOption.length >= option.max_select) {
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
    setCart((current) => current.map((line) => (line.key === key ? { ...line, quantity: Math.min(100, quantity) } : line)));
  }

  async function requestLocation() {
    if (!isGeolocationAvailable()) {
      setLocationStatus("unsupported");
      setLocationMessage("Browser atau perangkat ini tidak mendukung pemeriksaan lokasi.");
      return;
    }
    if (!window.isSecureContext) {
      setLocationStatus("unsupported");
      setLocationMessage("Deteksi lokasi membutuhkan koneksi HTTPS. Buka halaman melalui https:// atau localhost.");
      return;
    }

    const permission = await getGeolocationPermissionState();
    if (permission === "denied") {
      setLocationStatus("denied");
      setLocationMessage("Izin lokasi ditolak. Aktifkan izin lokasi browser dan perangkat, lalu coba lagi.");
      return;
    }

    setLocationStatus("requesting");
    setLocationMessage("Memeriksa lokasi Anda…");
    try {
      const position = await getCurrentPositionWithFallback();
      const nextLatitude = position.coords.latitude;
      const nextLongitude = position.coords.longitude;
      const nextAccuracy = Math.round(position.coords.accuracy);
      if (
        !Number.isFinite(nextLatitude) ||
        !Number.isFinite(nextLongitude) ||
        nextLatitude < -90 ||
        nextLatitude > 90 ||
        nextLongitude < -180 ||
        nextLongitude > 180 ||
        !Number.isFinite(nextAccuracy) ||
        nextAccuracy < 0
      ) {
        setLocationStatus("error");
        setLocationMessage("Browser mengembalikan koordinat atau akurasi yang tidak valid.");
        return;
      }

      setLocation({
        latitude: nextLatitude,
        longitude: nextLongitude,
        accuracyM: nextAccuracy,
        capturedAt: new Date().toISOString(),
      });
      setLocationStatus("ready");
      setLocationMessage(
        nextAccuracy > 200
          ? `Akurasi lokasi masih rendah (±${nextAccuracy} m). Coba lagi di area terbuka.`
          : null,
      );
      setLocationPromptOpen(false);
      if (store.qrisAvailable || store.vaAvailable) return;
      setPaymentMethod("cash");
    } catch (error) {
      const failure = describeLocationError(error);
      setLocationStatus(failure.code === "permission_denied" ? "denied" : failure.code === "unsupported" ? "unsupported" : "error");
      setLocationMessage(failure.message);
    }
  }

  function choosePayment(method: PublicPaymentMethod) {
    setPaymentMethod(method);
    if (method === "cash" && !cashEligible) {
      setLocationPromptOpen(cashConfigured);
      if (!cashConfigured) setShowErrors(true);
    }
  }

  const payload = {
    orderType,
    customerName: customerName.trim(),
    customerContact: customerContact.trim() || undefined,
    notes: notes.trim() || undefined,
    paymentMethod,
    location: paymentMethod === "cash" && location ? location : undefined,
    items: cart.map((line) => ({
      productId: line.product.id,
      quantity: line.quantity,
      optionValueIds: line.modifiers.map((modifier) => modifier.valueId),
    })),
    idempotencyKey: idempotencyKey.current,
  };

  const ready =
    cart.length > 0 &&
    !minOrderMissing &&
    !nameMissing &&
    !phoneMissing &&
    selectedPaymentAvailable;

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    setShowErrors(true);
    if (!ready || !store.orderingOpen) {
      event.preventDefault();
      if(!nameMissing&&!phoneMissing&&paymentMethod==="cash"&&!cashEligible&&cashConfigured)setLocationPromptOpen(true);
      else if(nameMissing||phoneMissing)event.currentTarget.querySelector<HTMLInputElement>(nameMissing?"#customerName":"#customerContact")?.focus();
      return;
    }
    if (online) return;

    event.preventDefault();
    if (paymentMethod !== "cash") {
      setSyncMessage("QRIS tidak tersedia saat offline. Pilih pembayaran tunai.");
      return;
    }
    if (!cashEligible || !location) {
      setSyncMessage("Pesanan tunai offline memerlukan lokasi perangkat yang terverifikasi.");
      setLocationPromptOpen(cashConfigured);
      return;
    }
    if (!isFreshLocation(location.capturedAt, 120_000)) {
      setLocationStatus("error");
      setLocationMessage("Lokasi sudah terlalu lama. Perbarui lokasi sebelum melanjutkan.");
      setLocationPromptOpen(true);
      return;
    }

    const queuedAt = new Date().toISOString();
    const queuedPayload: Omit<PublicOrderInput, "slug"> = {
      ...payload,
      paymentMethod: "cash",
      location,
      offlineQueuedAt: queuedAt,
    };
    const entry: QueuedPublicOrder = {
      id: idempotencyKey.current,
      queuedAt,
      slug: storeSlug,
      payload: queuedPayload,
      summary: {
        receiptRef: localReceiptRef("OFF"),
        customerName: customerName.trim(),
        itemCount,
        totalIdr: totals.totalIdr,
      },
    };
    const queued = enqueuePublicOrder(storeSlug, entry);
    if (!queued.ok) {
      setSyncMessage(queued.error);
      return;
    }

    setSavedOrder(entry);
    setCart([]);
    setNotes("");
    setCartOpen(false);
    setShowErrors(false);
    setSyncMessage(null);
    setPaymentMethod(online ? defaultPayment : "cash");
    idempotencyKey.current = orderKey();
  }

  const cartPanelProps: CartPanelProps = {
    paused,
    store,
    cart,
    itemCount,
    totals,
    payload,
    orderType,
    onOrderTypeChange: setOrderType,
    paymentMethod,
    onChoosePayment: choosePayment,
    online,
    cashEligible,
    locationDistance,
    cashUnavailableReason,
    cashConfigured,
    onOpenLocation: () => setLocationPromptOpen(true),
    customerName,
    onCustomerNameChange: setCustomerName,
    customerContact,
    onCustomerContactChange: setCustomerContact,
    notes,
    onNotesChange: setNotes,
    showErrors,
    orderingOpen: store.orderingOpen,
    onSubmit: handleFormSubmit,
    onQuantityChange: setQuantity,
  };

  return (
    <div style={{paddingBottom:"calc(190px + env(safe-area-inset-bottom))"}}>
      <CustomerPoints slug={storeSlug} name={store.tenant.name} enabled={store.pointsEnabled} onPage={setCustomerPage}/>
      {!customerPage&&<>
      {!online || queuedOrders.length > 0 || syncedOrders.length > 0 || rejectedOrders.length > 0 || syncMessage ? (
        <div className="mb-4 rounded border border-line bg-white px-3 py-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                {!online ? <CloudOff className="h-3.5 w-3.5 text-warning" /> : <CheckCircle2 className="h-3.5 w-3.5 text-positive" />}
                {!online
                  ? "Koneksi terputus"
                  : queuedOrders.length > 0
                    ? "Antrean offline"
                    : "Pesanan offline terkirim"}
              </p>
              <p className="mt-0.5 text-2xs leading-5 text-muted">
                {!online
                  ? "Pesanan tunai tetap dapat dibuat dan disimpan di perangkat ini. Pesanan dikirim otomatis setelah internet kembali. QRIS dinonaktifkan sementara."
                  : queuedOrders.length > 0
                    ? "Pesanan yang tersimpan akan dikirim ke toko secara otomatis. Jangan tutup aplikasi sebelum antrean kosong."
                    : "Pesanan offline sudah diterima toko. Buka tautan status di bawah untuk melihat perkembangannya."}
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
                {syncing ? "Mengirim…" : "Kirim sekarang"}
              </button>
            ) : null}
          </div>
          {queuedOrders.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-line pt-2">
              {queuedOrders.map((queued) => (
                <li key={queued.id} className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                  <span className="font-mono font-medium text-ink">{queued.summary.receiptRef}</span>
                  <span className="flex flex-wrap items-center gap-2 text-muted">
                    <span>
                      {queued.summary.itemCount} item · {formatIDR(queued.summary.totalIdr)} · tunai
                    </span>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Batalkan pesanan offline ${queued.summary.receiptRef}? Pesanan ini belum terkirim ke toko dan akan dihapus dari perangkat.`,
                          )
                        ) {
                          return;
                        }
                        removeQueuedPublicOrder(storeSlug, queued.id);
                        setQueuedOrders(listQueuedPublicOrders(storeSlug));
                      }}
                      className="rounded border border-line px-1.5 py-0.5 text-2xs text-danger hover:bg-dangerSoft disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Batalkan
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {rejectedOrders.length > 0 ? (
            <div className="mt-2 border-t border-line pt-2">
              <p className="text-2xs font-semibold text-danger">Pesanan offline gagal dikirim</p>
              <ul className="mt-1 space-y-1">
                {rejectedOrders.slice(-2).map((rejected) => (
                  <li key={rejected.id} className="text-2xs leading-4 text-danger">
                    {rejected.ref}: {rejected.reason} Buat pesanan baru atau hubungi kasir.
                  </li>
                ))}
              </ul>
              {rejectedOrders.length > 2 ? (
                <p className="mt-0.5 text-2xs text-muted">
                  {rejectedOrders.length - 2} pesan lama disembunyikan.
                </p>
              ) : null}
              <div className="mt-1 text-right">
                <button
                  type="button"
                  onClick={() => {
                    clearRejectedPublicOrders(storeSlug);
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
                  {synced.ref} terkirim sebagai pesanan {synced.orderNumber}.{" "}
                  <a href={`/order/${storeSlug}/status/${synced.token}${synced.cashToken ? `?cashToken=${encodeURIComponent(synced.cashToken)}` : ""}`} className="font-medium underline">
                    Lihat status
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {syncedOrders.length > 0 ? (
            <div className="mt-1 text-right">
              <button
                type="button"
                onClick={() => {
                  clearSyncedPublicOrders(storeSlug);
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

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="rounded border border-line bg-white p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={`Cari menu di ${store.tenant.name}`}
                className="input-base pl-8"
                aria-label="Cari menu"
              />
            </div>
            <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              <button type="button" onClick={() => setCategoryId("")} className={cn("shrink-0 rounded border px-2.5 py-1 text-xs font-medium", !categoryId ? "store-chip-active border-transparent" : "border-line bg-white text-ink")}>
                Semua
              </button>
              {store.categories.map((category: Category) => (
                <button key={category.id} type="button" onClick={() => setCategoryId(category.id)} className={cn("shrink-0 rounded border px-2.5 py-1 text-xs font-medium", categoryId === category.id ? "store-chip-active border-transparent" : "border-line bg-white text-ink")}>
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-6">
            {store.products.length === 0 ? (
              <div className="rounded border border-line bg-white px-4 py-10 text-center">
                <p className="text-sm font-medium text-ink">Menu belum tersedia</p>
                <p className="mt-1 text-xs text-muted">Toko belum menambahkan produk.</p>
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="rounded border border-line bg-white px-4 py-10 text-center">
                <p className="text-sm font-medium text-ink">Menu tidak ditemukan</p>
                <p className="mt-1 text-xs text-muted">Coba kata kunci atau kategori lain.</p>
              </div>
            ) : (
              store.categories
                .map((category) => ({
                  category,
                  products: visibleProducts.filter((product) => product.category_id === category.id),
                }))
                .filter((group) => group.products.length > 0)
                .map(({ category, products }) => (
                  <section key={category.id}>
                    <h2 className="mb-2 text-sm font-semibold text-ink">{category.name}</h2>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {products.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => openProduct(product)}
                          disabled={!store.orderingOpen}
                          className="flex min-h-[86px] flex-col justify-between rounded border border-line bg-white p-3 text-left transition-colors hover:border-ink/25 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium leading-5 text-ink">{product.name}</p>
                              {product.is_featured ? <span className="store-accent shrink-0 text-[10px] font-semibold uppercase tracking-wide">Unggulan</span> : null}
                            </div>
                            {product.description ? <p className="mt-0.5 line-clamp-2 text-2xs leading-4 text-muted">{product.description}</p> : null}
                            {product.options && product.options.length > 0 ? <p className="mt-1 text-[10px] text-muted">Ada pilihan</p> : null}
                          </div>
                          <p className="store-price mt-2 text-sm font-semibold tabular-nums">{formatIDR(product.price_idr)}</p>
                        </button>
                      ))}
                    </div>
                  </section>
                ))
            )}
            {visibleProducts.some((product) => !product.category_id) ? (
              <section>
                <h2 className="mb-2 text-sm font-semibold text-ink">Lainnya</h2>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {visibleProducts.filter((product) => !product.category_id).map((product) => (
                    <button key={product.id} type="button" onClick={() => openProduct(product)} disabled={!store.orderingOpen} className="rounded border border-line bg-white p-3 text-left transition-colors hover:border-ink/25 disabled:opacity-60">
                      <p className="text-sm font-medium text-ink">{product.name}</p>
                      {product.description ? <p className="mt-0.5 line-clamp-2 text-2xs text-muted">{product.description}</p> : null}
                      <p className="store-price mt-2 text-sm font-semibold tabular-nums">{formatIDR(product.price_idr)}</p>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-4 h-[calc(100vh-2rem)] supports-[height:100dvh]:h-[calc(100dvh-2rem)] overflow-hidden rounded border border-line bg-white shadow-panel">
            {!cartOpen&&<CartPanel {...cartPanelProps} />}
          </div>
        </aside>
      </div>

      {cart.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white p-3 lg:hidden">
          <button type="button" onClick={() => { setShowErrors(true); setCartOpen(true); }} className="store-button flex w-full items-center justify-between rounded px-4 py-3 text-sm font-semibold">
            <span className="flex items-center gap-2"><ShoppingBag className="h-4 w-4" /> {itemCount} item</span>
            <span>{formatIDR(totals.totalIdr)} · Lihat pesanan</span>
          </button>
        </div>
      ) : null}

      {cartOpen ? (
        <OrderLayer label="Lihat pesanan" mobile sheet onClose={()=>setCartOpen(false)}>
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Tutup keranjang" onClick={() => setCartOpen(false)} />
          <div className="relative flex h-[95%] min-h-0 w-full flex-col overflow-hidden rounded-t-lg bg-white">
            <div className="flex justify-end border-b border-line p-2">
              <button type="button" onClick={() => setCartOpen(false)} className="rounded p-1.5 text-muted hover:bg-paper" aria-label="Tutup">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden"><CartPanel {...cartPanelProps} /></div>
          </div>
        </OrderLayer>
      ) : null}

      {!store.orderingOpen ? (
        <div className="mt-4 flex items-start gap-2 rounded border border-warning/25 bg-warningSoft px-3 py-2 text-xs leading-5 text-warning">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {store.closedReason ?? "Toko sedang tidak menerima pesanan."}
        </div>
      ) : null}

      {selectedProduct ? (
        <OrderLayer label="Pilihan produk" sheet onClose={()=>setSelectedProduct(null)}>
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Tutup pilihan" onClick={() => setSelectedProduct(null)} />
          <div className="relative max-h-[95%] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-lg border border-line bg-white sm:rounded-lg">
            <div className="flex items-start justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">{selectedProduct.name}</h2>
                <p className="mt-0.5 text-xs text-muted">Pilih opsi untuk item ini.</p>
              </div>
              <button type="button" onClick={() => setSelectedProduct(null)} className="rounded p-1 text-muted" aria-label="Tutup">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 px-4 py-3">
              {selectedOptions.map((option) => (
                <fieldset key={option.id}>
                  <legend className="mb-1.5 text-[13px] font-medium text-ink">
                    {option.name}{option.is_required ? <span className="text-danger"> *</span> : null}
                    <span className="ml-1 text-2xs font-normal text-muted">{option.max_select > 1 ? `pilih hingga ${option.max_select}` : "pilih satu"}</span>
                  </legend>
                  <div className="space-y-1.5">
                    {(option.values ?? []).map((value) => {
                      const checked = selectedValues.includes(value.id);
                      return (
                        <label key={value.id} className={cn("flex cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-2 text-sm", checked ? "border-ink bg-paper" : "border-line")}>
                          <span className="flex items-center gap-2">
                            <input type={option.max_select > 1 ? "checkbox" : "radio"} checked={checked} onChange={() => toggleValue(option, value.id)} className="h-3.5 w-3.5" />
                            {value.name}
                          </span>
                          {value.price_delta_idr !== 0 ? <span className="text-xs tabular-nums text-muted">{value.price_delta_idr > 0 ? "+" : "−"}{formatIDR(Math.abs(value.price_delta_idr))}</span> : null}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              {optionError ? <p className="text-xs text-danger">{optionError}</p> : null}
            </div>
            <div className="border-t border-line p-4">
              <button type="button" onClick={confirmOptions} className="store-button w-full rounded px-4 py-2.5 text-sm font-semibold">
                Tambah ke pesanan · {formatIDR(selectedPrice)}
              </button>
            </div>
          </div>
        </OrderLayer>
      ) : null}
      {savedOrder ? (
        <OrderLayer label="Pesanan tersimpan" onClose={()=>setSavedOrder(null)}>
          <div className="absolute inset-0 bg-ink/40" aria-hidden />
          <div className="relative max-h-[95%] w-full max-w-sm overflow-y-auto overscroll-contain rounded border border-line bg-white p-4 shadow-panel">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-warningSoft text-warning">
              <CloudOff className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-sm font-semibold text-ink">Pesanan tersimpan di perangkat</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Tunjukkan referensi ini ke kasir bila diperlukan. Pesanan akan dikirim ke toko otomatis
              setelah koneksi internet kembali, lalu kasir mengonfirmasi pembayaran tunai.
            </p>
            <div className="mt-3 rounded border border-line bg-paper px-3 py-2">
              <p className="text-2xs uppercase tracking-wider text-muted">Referensi lokal</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-ink">{savedOrder.summary.receiptRef}</p>
              <p className="mt-1 text-2xs text-muted">
                {savedOrder.summary.customerName} · {savedOrder.summary.itemCount} item ·{" "}
                {formatIDR(savedOrder.summary.totalIdr)} · tunai
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSavedOrder(null)}
              className="store-button mt-4 w-full rounded px-4 py-2.5 text-sm font-semibold"
            >
              Mengerti
            </button>
            <p className="mt-2 text-center text-2xs leading-4 text-muted">
              Pembayaran belum lunas. Bayar tunai di kasir setelah pesanan diterima.
            </p>
          </div>
        </OrderLayer>
      ) : null}

      {locationPromptOpen && cashConfigured ? (
        <OrderLayer label="Periksa lokasi" onClose={()=>setLocationPromptOpen(false)}>
          <button
            type="button"
            className="absolute inset-0 bg-ink/40"
            aria-label="Tutup pemeriksaan lokasi"
            onClick={() => setLocationPromptOpen(false)}
          />
          <div className="relative max-h-[95%] w-full max-w-sm overflow-y-auto overscroll-contain rounded border border-line bg-white p-4 shadow-panel">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-accent">
                <MapPin className="h-4 w-4" />
              </span>
              <button type="button" onClick={() => setLocationPromptOpen(false)} className="rounded p-1 text-muted" aria-label="Tutup">
                <X className="h-4 w-4" />
              </button>
            </div>
            <h2 className="mt-3 text-sm font-semibold text-ink">Aktifkan lokasi untuk bayar tunai</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Toko memeriksa jarak perangkat dari lokasi toko. Pembayaran tunai hanya tersedia dalam radius{" "}
              {settings.cash_geofence_radius_m} m.{" "}
              {online
                ? paused?"QRIS online sedang dijeda. Pilih QRIS di kasir jika tersedia.":"QRIS online dapat dipilih tanpa lokasi bila tersedia."
                : "Saat offline, pesanan tunai memerlukan lokasi perangkat agar dapat disimpan dan diverifikasi ketika terkirim."}
            </p>
            {locationMessage ? (
              <p className={cn("mt-2 rounded border px-2.5 py-2 text-2xs leading-4", locationStatus === "denied" || locationStatus === "error" ? "border-warning/25 bg-warningSoft text-warning" : "border-line bg-paper text-muted")}>
                {locationMessage}
              </p>
            ) : null}
            <LocationGuide />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={requestLocation}
                disabled={locationStatus === "requesting"}
                className="store-button flex-1 rounded px-3 py-2 text-xs font-semibold disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-1.5">
                  <LocateFixed className="h-3.5 w-3.5" />
                  {locationStatus === "requesting" ? "Memeriksa…" : locationStatus === "denied" || locationStatus === "error" ? "Coba lagi" : "Izinkan lokasi"}
                </span>
              </button>
              <button type="button" onClick={() => setLocationPromptOpen(false)} className="rounded border border-line px-3 py-2 text-xs font-medium text-ink">
                Nanti
              </button>
            </div>
          </div>
        </OrderLayer>
      ) : null}
      </>}
    </div>
  );
}
