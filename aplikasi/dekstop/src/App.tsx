import {OnlinePicker,VaPanel} from "./components/OnlinePay";
import { Operations } from "./Operations";
import { PendingCash, RegisterTools, temporary, useRegister } from "./RegisterTools";
import { cartSubtotal } from "./lib/pos/cart";
import type { Basket } from "./localSales";
import { MaintenanceNotice } from './components/MaintenanceNotice';
import {Release} from "./Release";
import {CustomerTools} from "./components/CustomerTools"
declare const __MENU_BASE__:string;
import {QueuePanel,useQueue,type Board} from "../../../src/components/queue-live";
import {apiRequest as queueRequest} from "./lib/api/client";
import chime from "../../../public/wastra.wav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {useDisplay,type QrView} from "./components/CustomerDisplay";
import {QrisPanel} from "./components/QrisPanel";
import {useMonitorPairing} from "./components/MonitorPairing";
import { api } from "./lib/api/api";
import { ApiError, installation } from "./lib/api/client";
import { chooseCashierAccess } from "./lib/auth/permissions";
import {
  addToCart,
  canAdd,
  removeFromCart,
  setQuantity,
  type CartLine,
} from "./lib/pos/cart";
import { buildOrderInput, newIdempotencyKey } from "./lib/pos/checkout";
import {
  createTokenStore,
  type TokenPair,
  type TokenStore,
} from "./lib/storage/tokens";
import { clearMeta, loadMeta, saveMeta, type SessionMeta } from "./lib/storage/meta";
import { LoginScreen } from "./components/LoginScreen";
import { TenantPicker } from "./components/TenantPicker";
import { CashierScreen } from "./components/CashierScreen";
import { CashPaymentPanel } from "./components/CashPaymentPanel";
import { ReceiptView } from "./components/ReceiptView";
import { HistoryScreen } from "./components/HistoryScreen";
import type { AccessEntry, CashierMe, Category, Order, Product } from "./types/api";

type Screen = "login" | "select" | "cashier" | "history" | "receipt";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan tidak dikenal.";
}

export default function App() {
  const tokenStore = useMemo<TokenStore>(() => createTokenStore(), []);
  const [tokens, setTokens] = useState<TokenPair | null>(null);
  const tokensRef = useRef<TokenPair | null>(null);
  const [meta, setMeta] = useState<SessionMeta | null>(null);
  const metaRef = useRef<SessionMeta | null>(null);
  const [cashier, setCashier] = useState<CashierMe | null>(null);
  const [pickerEntries, setPickerEntries] = useState<AccessEntry[]>([]);
  const [screen, setScreen] = useState<Screen>("login");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [qrOnlyOff,setQrOnlyOff]=useState(false);
  const [branchQrisOff,setBranchQrisOff]=useState(false);
  useEffect(()=>{
    setBranchQrisOff(false);
    if(!cashier||!tokens)return;
    let stopped=false;
    let inFlight=false;
    const check=async()=>{
      if(inFlight||document.hidden)return;
      inFlight=true;
      try{
        const status=await api.qrisAvailability(tokens.accessToken,cashier.tenant.id);
        if(!stopped)setQrOnlyOff(status.qris===false);
        if(!stopped)setBranchQrisOff(false);
      }catch(e){
        if(!stopped&&e instanceof ApiError&&e.code==="QRIS_BRANCH_DISABLED")setBranchQrisOff(true);
      }finally{inFlight=false}
    };
    void check();
    const timer=setInterval(check,30000);
    window.addEventListener("focus",check);
    return ()=>{stopped=true;clearInterval(timer);window.removeEventListener("focus",check)};
  },[cashier,tokens]);
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bank,setBank]=useState("")
  const [method,setMethod]=useState<"cash"|"qris">("cash");
  const [qr,setQr]=useState<QrView|null>(null);
  const [confirmed,setConfirmed]=useState<Order|null>(null);
  useEffect(()=>{
    if(!confirmed)return;
    const t=setTimeout(()=>setConfirmed(null),8000);
    return ()=>clearTimeout(t);
  },[confirmed]);
  const visibleOrder=screen==="cashier"?pendingOrder:null;
  const thanks=screen==="receipt" && confirmed?.id===receipt?.id?confirmed:null;
  const queue=useQueue(cashier&&tokens?cashier.tenant.id+cashier.branch?.id:"",async(action,id)=>{
    const result=await queueRequest<{board:Board|null}>("/v1/queue",{token:tokens!.accessToken,tenantId:cashier!.tenant.id,method:"POST",body:{action,id},timeoutMs:7000});
    return result.board?{...result.board,menuBase:__MENU_BASE__}:null;
  });
  const displayStore=cashier?.branch?.name || cashier?.tenant.name || "";
  const queueWire=useDisplay(cashier&&queue.board?{
    board:queue.board,store:displayStore,total:0,lines:[],state:"cart",
  }:null,"queue");
  const wired=useDisplay(cashier?{
    playlist:queue.board?.playlist,promo:queue.board?.promo,
    store:displayStore,lines:visibleOrder?.items?.map(item=>({name:item.product_name||"Produk",count:item.quantity,amount:item.total_idr}))??[],total:visibleOrder?.total_idr??thanks?.total_idr??0,
    state:bank&&visibleOrder?"cart":thanks?.payments?.some(p=>p.payment_method==="qris"&&p.status==="paid")?"paid":visibleOrder&&(method==="qris"||!!qr)?"qris":"cart",
    qr:visibleOrder&&(method==="qris"||!!qr)?qr:null,
  }:null,"qris");
  const remotePayment=thanks?.payments?.find(p=>p.payment_method==="qris"&&p.status==="paid")?.id ??
    (visibleOrder && (method==="qris"||!!qr) ? qr?.paymentId : null);
  const pairing=useMonitorPairing(tokens?.accessToken??"",cashier?.tenant.id??"",remotePayment??null,wired,"qris");
  const queuePair=useMonitorPairing(tokens?.accessToken??"",queue.board?cashier?.tenant.id??"":"",null,queueWire,"queue");

  const [paying, setPaying] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [historyOrders, setHistoryOrders] = useState<Order[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [connection, setConnection] = useState<"online" | "offline">(
    typeof navigator !== "undefined" && navigator.onLine ? "online" : "offline",
  );
  const book = useRegister(cashier, tokens?.accessToken ?? "", connection === "online");
  const [offlineCash, setOfflineCash] = useState(false);
  const keysRef = useRef({
    order: newIdempotencyKey("order"),
    payment: newIdempotencyKey("pay"),
  });

  useEffect(() => {
    tokensRef.current = tokens;
  }, [tokens]);

  useEffect(() => {
    metaRef.current = meta;
  }, [meta]);

  useEffect(() => {
    const update = () => setConnection(navigator.onLine ? "online" : "offline");
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const loadCatalog = useCallback(async (me: CashierMe, token: string) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [productData, categoryData] = await Promise.all([
        api.products(token, me.tenant.id),
        api.categories(token, me.tenant.id),
      ]);
      setProducts(productData.products);
      setCategories(categoryData.categories);
    } catch (error) {
      if (temporary(error) && metaRef.current?.tenantId === me.tenant.id) {
        setNotice("Koneksi terganggu. Menggunakan katalog terakhir.");
      } else {
        setProducts([]);
        setCategories([]);
      }
      setCatalogError(errorMessage(error));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const enterCashier = useCallback(
    async (entry: AccessEntry, pair: TokenPair) => {
      const attempt = async (branchId?: string) =>
        api.cashierMe(pair.accessToken, entry.id, branchId);

      let me: CashierMe;
      try {
        me = await attempt(metaRef.current?.branchId ?? undefined);
      } catch (error) {
        if (error instanceof ApiError && error.status === 403 && metaRef.current?.branchId) {
          me = await attempt(undefined);
        } else {
          throw error;
        }
      }

      if (!me.branch) {
        throw new ApiError("VALIDATION_ERROR", "Cabang kasir belum ditetapkan.", 422);
      }

      tokensRef.current = pair;
      metaRef.current = {
        tenantId: entry.id,
        branchId: me.branch.id,
        email: me.user?.email ?? null,
      };
      setTokens(pair);
      setMeta(metaRef.current);
      saveMeta(metaRef.current);
      setCashier(me);
      setPickerEntries([]);
      setNotes("");
      setCart([]);
      setPendingOrder(null);
      setReceipt(null);
      setCheckoutError(null);
      setNotice(null);
      setScreen("cashier");
      await loadCatalog(me, pair.accessToken);
    },
    [loadCatalog],
  );

  useEffect(() => {
    let active = true;

    async function run() {
      const stored = await tokenStore.load();
      if (!stored) {
        if (active) setScreen("login");
        return;
      }

      tokensRef.current = stored;
      try {
        const session = await api.session(stored.accessToken);
        const cashiers = chooseCashierAccess(session.access.filter(entry => entry.id === installation?.tenant_id));
        if (cashiers.length === 1) {
          await enterCashier(cashiers[0], stored);
        } else {
          const previous = loadMeta();
          setMeta({
            tenantId: cashiers[0].id,
            branchId: previous?.branchId ?? null,
            email: null,
          });
          setPickerEntries(cashiers);
          setScreen("select");
        }
      } catch (error) {
        if (!active) return;

        if (error instanceof ApiError && (error.status === 401 || error.code === "TOKEN_INVALID")) {
          if (stored.refreshToken) {
            try {
              const refreshed = await api.refresh(stored.refreshToken);
              const pair: TokenPair = {
                accessToken: refreshed.access_token,
                refreshToken: refreshed.refresh_token,
              };
              await tokenStore.save(pair);
              tokensRef.current = pair;
              setTokens(pair);
              const session = await api.session(pair.accessToken);
              const cashiers = chooseCashierAccess(session.access.filter(entry => entry.id === installation?.tenant_id));
              if (cashiers.length === 1) {
                await enterCashier(cashiers[0], pair);
              } else {
                setPickerEntries(cashiers);
                setMeta({ tenantId: cashiers[0].id, branchId: null, email: null });
                setScreen("select");
              }
              return;
            } catch {
              // Fall through to logout.
            }
          }

          await tokenStore.clear();
          clearMeta();
          tokensRef.current = null;
          setTokens(null);
          if (active) setScreen("login");
          return;
        }

        if (active) {
          if (error instanceof ApiError && error.status === 403) {
            await tokenStore.clear().catch(() => undefined);
            clearMeta();
            tokensRef.current = null;
            setTokens(null);
            setLoginError("Akses kasir tidak valid atau cabang belum ditetapkan. Masuk ulang.");
            setScreen("login");
            return;
          }
          setLoginError("Sesi tidak dapat diverifikasi. Masuk ulang.");
          setScreen("login");
        }
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [tokenStore, enterCashier]);

  const handleLogin = async (email: string, password: string) => {
    setLoginBusy(true);
    setLoginError(null);
    try {
      const auth = await api.login(email, password);
      const pair: TokenPair = {
        accessToken: auth.access_token,
        refreshToken: auth.refresh_token,
      };
      await tokenStore.save(pair);
      tokensRef.current = pair;
      setTokens(pair);

      const session = await api.session(pair.accessToken);
      const cashiers = chooseCashierAccess(session.access.filter(entry => entry.id === installation?.tenant_id));
      if (cashiers.length === 1) {
        await enterCashier(cashiers[0], pair);
      } else {
        setPickerEntries(cashiers);
        const previous = loadMeta();
        const nextMeta = {
          tenantId: cashiers[0].id,
          branchId: previous?.branchId ?? null,
          email: null,
        };
        setMeta(nextMeta);
        saveMeta(nextMeta);
        setScreen("select");
      }
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.code === "FORBIDDEN")) {
        await tokenStore.clear().catch(() => undefined);
        clearMeta();
        tokensRef.current = null;
        setTokens(null);
      }
      setLoginError(errorMessage(error));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleSelectTenant = async (entry: AccessEntry) => {
    const pair = tokensRef.current;
    if (!pair) return;
    setLoginError(null);
    try {
      await enterCashier(entry, pair);
    } catch (error) {
      setLoginError(errorMessage(error));
      setScreen("select");
    }
  };

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2400);
    return () => clearTimeout(timer);
  }, [notice]);

  function resetKeys() {
    keysRef.current = { order: newIdempotencyKey("order"), payment: newIdempotencyKey("pay") };
  }

  function basket(): Basket {
    return {
      notes: notes.trim() || undefined, id: keysRef.current.order, at: Date.now(), total: cartSubtotal(cart),
      lines: cart.map(({product,quantity}) => ({productId:product.id,name:product.name,quantity})),
    };
  }

  function replaceCart(lines: CartLine[], message: string, restoredNotes = "") {
    setNotes(restoredNotes);
    resetKeys();
    setCart(lines);
    setCheckoutError(null);
    setNotice(message);
  }

  function deferCash(received: number, order?: Order) {
    const draft = basket();
    if (order) {
      draft.notes = order.notes ?? undefined;
      draft.total = order.total_idr;
      draft.lines = order.items?.map(item => ({
        productId:item.product_id, name:item.product_name || item.product_id, quantity:item.quantity,
      })) ?? draft.lines;
    }
    if (!book.enqueue({
      ...draft, payment:keysRef.current.payment, received, orderId:order?.id, number:order?.order_number,
      attempts:0, next:0, log:[],
    })) {
      setCheckoutError("Gagal menyimpan transaksi. Periksa ruang perangkat sebelum melanjutkan.");
      return;
    }
    setOfflineCash(false);
    setPendingOrder(null);
    setQr(null);
    replaceCart([], "Tunai tersimpan di perangkat. Menunggu konfirmasi server.");
  }

  const handleAdd = (product: Product) => {
    if (busy) return;
    const line = cart.find((item) => item.product.id === product.id);
    const currentQuantity = line?.quantity ?? 0;
    if (!canAdd(product, currentQuantity, 1)) {
      setNotice("Stok atau ketersediaan produk tidak mencukupi.");
      return;
    }
    resetKeys();
    setCheckoutError(null);
    setCart(addToCart(cart, product, 1));
    setNotice(`${product.name} ditambahkan ke keranjang.`);
  };

  const handleDecrease = (productId: string) => {
    if (busy) return;
    resetKeys();
    setCheckoutError(null);
    const line = cart.find((item) => item.product.id === productId);
    if (!line) return;
    if (line.quantity > 1) setCart(setQuantity(cart, productId, line.quantity - 1));
    else handleRemove(productId);
  };

  const handleRemove = (productId: string) => {
    if (busy) return;
    resetKeys();
    setCheckoutError(null);
    if (cart.length === 1) setNotes("");
    setCart(removeFromCart(cart, productId));
  };

  const finishOrder = (order: Order) => {
    if(!order.paid_at)return;
    if(queue.board)void queue.update();
    if(sessionStorage.getItem("last-paid")!==order.id){
      sessionStorage.setItem("last-paid",order.id);
      void new Audio(chime).play().catch(()=>{});
    }
    setConfirmed(order);
    setQr(null);
    setReceipt(order);
    setPendingOrder(null);
    setNotes("");
    setCart([]);
    setCheckoutError(null);
    setNotice(null);
    keysRef.current = {
      order: newIdempotencyKey("order"),
      payment: newIdempotencyKey("pay"),
    };
    setScreen("receipt");
  };

  const [picker,setPicker]=useState<{va:boolean;qris:boolean;care?:{va:boolean;qris:boolean}}|null>(null)
  const startCheckout = async (choice:"cash"|"qris",selected?:string) => {
    if (!cashier?.branch || cart.length === 0 || busy) return;
    setNotice(null);
    if (cart.length > 50) {
      setCheckoutError("Maksimal 50 jenis produk per transaksi.");
      return;
    }
    const token = tokensRef.current?.accessToken;
    if (!token) return;

    setCheckoutError(null);
    if (!navigator.onLine) {
      if (choice === "cash") setOfflineCash(true);
      else setCheckoutError("QRIS memerlukan koneksi internet.");
      return;
    }
    setBusy(true);
    if(choice==="qris"){
      try{
        const available=await api.qrisAvailability(token,cashier.tenant.id);
        if(selected===undefined){setPicker({care:available.care,va:!!available.va,qris:available.qris!==false});setBusy(false);return}
        if(!selected&&available.qris===false){setCheckoutError("QRIS tidak tersedia.");setBusy(false);return}
        if(selected&&!available.va){setCheckoutError("VA tidak tersedia.");setBusy(false);return}
        if(available.environment==="sandbox" && !window.confirm("Mode sandbox. Pembayaran ini hanya untuk pengujian, tanpa uang asli. Lanjutkan?")) {
          setBusy(false);
          return;
        }
      }catch(e){
        if(e instanceof ApiError&&e.code==="QRIS_BRANCH_DISABLED")setBranchQrisOff(true);
        setCheckoutError(e instanceof ApiError && [404,501].includes(e.status)
          ?"QRIS belum tersedia di server. Hubungi Admin OMZETARA.":errorMessage(e));
        setBusy(false);
        return;
      }
    }
    setBank(selected??"");
    setMethod(choice);
    let last: unknown = null;

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const input = buildOrderInput({
            branchId: cashier.branch.id,
            notes,
            items: cart.map((line) => ({
              productId: line.product.id,
              quantity: line.quantity,
            })),
            idempotencyKey: keysRef.current.order,
          });
          const order = await api.createOrder(
            input,
            token,
            cashier.tenant.id,
            keysRef.current.order,
          );
          setPendingOrder(order);
          if (order.paid_at) finishOrder(order);
          return;
        } catch (error) {
          last = error;
          const retryable =
            error instanceof ApiError &&
            (error.status >= 500 || error.code === "NETWORK_ERROR" || error.code === "TIMEOUT");
          if (!retryable) break;
        }
      }
    } finally {
      setBusy(false);
    }

    if (choice === "cash" && last instanceof ApiError && last.status === 0) {
      setOfflineCash(true);
      return;
    }
    setCheckoutError(last instanceof ApiError && last.status >= 500
      ? "Pesanan belum terkonfirmasi. Periksa riwayat sebelum mencoba lagi."
      : errorMessage(last ?? new Error("Gagal membuat pesanan.")));
  };

  const confirmCash = async (cashReceivedIdr: number) => {
    if (!pendingOrder || !cashier) return;
    const token = tokensRef.current?.accessToken;
    if (!token) return;

    if (!navigator.onLine) {
      deferCash(cashReceivedIdr, pendingOrder);
      return;
    }
    setPaying(true);
    setCheckoutError(null);
    try {
      const paid = await api.payCash(
        pendingOrder.id,
        {
          idempotencyKey: keysRef.current.payment,
          cashReceivedIdr,
        },
        token,
        cashier.tenant.id,
      );
      finishOrder(paid);
    } catch (error) {
      if (temporary(error) && error instanceof ApiError && error.status !== 429) {
        deferCash(cashReceivedIdr, pendingOrder);
      } else if (error instanceof ApiError && error.code==="QRIS_ACTIVE"){
        setMethod("qris");
      } else if (error instanceof ApiError && error.status === 409) {
        try {
          const current = await api.order(pendingOrder.id, token, cashier.tenant.id);
          if (current.paid_at) finishOrder(current);
          else setCheckoutError("Transaksi tidak dapat dilunasi. Periksa riwayat.");
        } catch {
          setCheckoutError(errorMessage(error));
        }
      } else {
        setCheckoutError(errorMessage(error));
      }
    } finally {
      setPaying(false);
    }
  };

  const handleCancelPayment = () => {
    setPendingOrder(null);
    setNotes("");
    setCart([]);
    setCheckoutError(null);
    resetKeys();
    setQr(null);
    setNotice("Pesanan tersimpan. Periksa status di Riwayat.");
  };

  const handlePayUnpaid = async (order: Pick<Order,"id">, choice:"cash"|"qris") => {
    const token=tokensRef.current?.accessToken;
    if(!cashier || !token)return;
    if (book.sales.some(s=>!s.done && s.orderId===order.id)) {
      const message = "Tunai sudah dicatat di perangkat. Periksa sinkronisasi sebelum membayar lagi.";
      if (screen==="cashier") throw new Error(message);
      setHistoryError(message);
      return;
    }
    setHistoryLoading(true);
    try{
      const current=await api.order(order.id,token,cashier.tenant.id);
      if(current.paid_at){setReceipt(current);setScreen("receipt");return}
      const active=current.payments?.some(p=>p.payment_method==="qris" && !["failed","cancelled","expired"].includes(p.status));
      const target=active?"qris":choice;
      if(target==="qris"&&!active){
        const available=await api.qrisAvailability(token,cashier.tenant.id);
        if(available.qris===false){setCheckoutError("QRIS tidak aktif di cabang ini.");return}
        if(available.environment==="sandbox"&&!window.confirm("Mode sandbox. QRIS hanya untuk pengujian, tanpa uang asli. Lanjutkan?"))return;
      }
      setBank("");
      setMethod(target);
      keysRef.current.payment = "pay-" + order.id;
      setPendingOrder(current);
      setCheckoutError(null);
      setScreen("cashier");
    }catch(e){if(screen==="cashier")throw e;setHistoryError(errorMessage(e))}
    finally{setHistoryLoading(false)}
  };

  const handleNewTransaction = () => {
    resetKeys();
    setReceipt(null);
    setPendingOrder(null);
    setNotes("");
    setCart([]);
    setCheckoutError(null);
    setScreen("cashier");
    if (cashier && tokensRef.current) {
      void loadCatalog(cashier, tokensRef.current.accessToken);
    }
  };

  useEffect(() => {
    if (screen !== "history" || !cashier) return;
    const token = tokensRef.current?.accessToken;
    if (!token) return;

    let active = true;
    setHistoryLoading(true);
    setHistoryError(null);
    api
      .orders(token, cashier.tenant.id)
      .then((data) => {
        if (active) setHistoryOrders(data.orders);
      })
      .catch((error: unknown) => {
        if (active) setHistoryError(errorMessage(error));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [screen, cashier?.tenant.id, historyReloadKey]);

  const handleRetryHistory = () => {
    setHistoryError(null);
    setHistoryReloadKey((value) => value + 1);
  };

  const openOrderDetail = async (orderId: string) => {
    const token = tokensRef.current?.accessToken;
    if (!token || !cashier) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const order = await api.order(orderId, token, cashier.tenant.id);
      setReceipt(order);
      setScreen("receipt");
    } catch (error) {
      setHistoryError(errorMessage(error));
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleLogout = async () => {
    void pairing.stop();void queuePair.stop();
    resetKeys();
    await tokenStore.clear().catch(() => undefined);
    clearMeta();
    tokensRef.current = null;
    setTokens(null);
    setCashier(null);
    setPickerEntries([]);
    setProducts([]);
    setCategories([]);
    setNotes("");
    setCart([]);
    setPendingOrder(null);
    setReceipt(null);
    setCheckoutError(null);
    setNotice(null);
    setConfirmed(null);
    setQr(null);
    setScreen("login");
  };

  const monitor=<>
    {cashier && <Operations unsynced={book.sales.filter(s=>!s.done).length} cashier={cashier} token={tokens?.accessToken??""} />}
    <RegisterTools book={book} cart={cart} products={products} busy={busy || historyLoading}
      basket={basket} replace={replaceCart} />
    {cart.length > 0 && <label className="field" style={{gridColumn:"1 / -1"}}>
      <span>Catatan dapur (opsional)</span>
      <input value={notes} maxLength={1000} disabled={busy || !cart.length}
        placeholder="Contoh: Sambal dipisah" onChange={event=>{
          resetKeys();
          setNotes(event.target.value);
        }} />
    </label>}
    <details className="customer-devices">
      <summary>Pelanggan &amp; layar</summary>
      <div>
        {cashier && tokens && <CustomerTools mid={pairing.mid} token={tokens.accessToken}
          tenantId={cashier.tenant.id} empty={!cart.length} pay={id=>handlePayUnpaid({id},"qris")}/>}
        <QueuePanel queue={queue}/>
        {queue.board && queuePair.button}
        {pairing.button}
      </div>
    </details>
  </>;
  return (
    <div className="app-shell">
      {picker&&<OnlinePicker care={picker.care} qris={picker.qris} va={picker.va} close={()=>setPicker(null)} select={b=>{setPicker(null);void startCheckout("qris",b)}}/>}
      <MaintenanceNotice accessToken={tokens?.accessToken} />
      {(screen!=="cashier"||pendingOrder)&&<Release compact blocked={Boolean(pendingOrder)||busy||loginBusy||paying||cart.length>0}/>}
      {pairing.popup}{queuePair.popup}
      {notice && screen !== "login" ? <div className="toast" role="status">{notice}</div> : null}

      {screen === "login" ? (
        <LoginScreen
          onLogin={handleLogin}
          busy={loginBusy}
          error={loginError}
          notice={screen === "login" && !tokens ? notice : null}
        />
      ) : null}

      {screen === "select" ? (
        <TenantPicker
          entries={pickerEntries}
          onPick={handleSelectTenant}
          busy={busy || loginBusy}
          error={loginError}
        />
      ) : null}

      {screen === "cashier" && cashier ? (
        offlineCash ? (
          <PendingCash total={cartSubtotal(cart)} error={checkoutError}
            save={amount=>deferCash(amount)} cancel={()=>{setOfflineCash(false);setCheckoutError(null)}} />
        ) : pendingOrder ? (
          method==="qris"&&bank ? <VaPanel order={pendingOrder} bank={bank} token={tokens?.accessToken??""} tenantId={cashier.tenant.id} onPaid={finishOrder} leave={handleCancelPayment}/> :
          method==="qris" ? <QrisPanel order={pendingOrder} token={tokens?.accessToken??""}
            tenantId={cashier.tenant.id} monitor={pairing.button} onPaid={finishOrder}
            onLeave={handleCancelPayment} onQr={setQr}/> :
          <CashPaymentPanel monitor={pairing.button}
            split={qrOnlyOff||branchQrisOff||connection==="offline"?undefined:{token:tokens?.accessToken??"",tenantId:cashier.tenant.id,onPaid:finishOrder,onQr:setQr}}
            order={pendingOrder}
            busy={paying}
            error={checkoutError}
            onPay={confirmCash}
            onCancel={handleCancelPayment}
          />
        ) : (
          <CashierScreen
            branchQrisOff={branchQrisOff || connection === "offline"}
            cashier={cashier}
            products={products}
            categories={categories}
            cart={cart}
            connection={connection}
            catalogLoading={catalogLoading}
            catalogError={catalogError}
            busy={busy}
            checkoutError={checkoutError}
            onAdd={handleAdd}
            onDecrease={handleDecrease}
            onRemove={handleRemove}
            monitor={monitor}
            onCheckout={startCheckout}
            onRetryCatalog={() => {
              if (cashier && tokensRef.current) {
                void loadCatalog(cashier, tokensRef.current.accessToken);
              }
            }}
            onOpenHistory={() => setScreen("history")}
            onLogout={() => void handleLogout()}
            onScanError={setNotice}
          />
        )
      ) : null}

      {screen === "history" && cashier ? (
        <HistoryScreen
          orders={historyOrders}
          loading={historyLoading}
          error={historyError}
          onRetry={handleRetryHistory}
          onSelect={openOrderDetail}
          onPay={handlePayUnpaid}
          onBack={() => setScreen("cashier")}
        />
      ) : null}

      {screen === "receipt" && receipt && cashier ? (
        <ReceiptView celebrate={!!thanks} mid={pairing.mid} key={receipt.id} token={tokens?.accessToken??""}
          order={receipt}
          ticket={queue.board?.tickets.find(t=>t.id===receipt.id)?.number}
          cashier={cashier}
          onNew={handleNewTransaction}
          onHistory={() => setScreen("history")}
        />
      ) : null}
    </div>
  );
}
