import {Release} from "../Release";
import { AutoPrintSetting } from "./AutoPrintSetting";
import {HolidayNotice} from "../../../../src/components/holiday-notice";
import {MotionLogo} from "../../../../src/components/brand-opening";
import { Star, QrCode, Banknote, Clock3, Coffee, Grid2X2, List, LogOut, Package, Plus, Search, ShoppingBasket, Store, Trash2, UserRound, Utensils } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CartLine } from "../lib/pos/cart";
import { cartCount, cartSubtotal } from "../lib/pos/cart";
import type { ScannerBuffer } from "../lib/pos/scanner";
import { createScannerBuffer } from "../lib/pos/scanner";
import type { Branch, Category, CashierMe, Product } from "../types/api";
import { Button, Card, Alert, Rupiah } from "./ui";

export function CartPanel({
  tenantId,
  lines,
  onIncrease,
  onDecrease,
  onRemove,
  onCheckout,
  branchQrisOff,
  busy,
}: {
  lines: CartLine[];
  tenantId?: string;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  branchQrisOff: boolean;
  onCheckout: (method:"cash"|"qris") => void;
  busy: boolean;
}) {
  return (
    <Card className="cart-panel">
      <div className="cart-head">
        <ShoppingBasket size={22}/><h2>Keranjang</h2>
        <span className="pill">{cartCount(lines)} item</span>
      </div>

      {lines.length === 0 ? (
        <div className="empty">
          <ShoppingBasket size={36} strokeWidth={1.5}/><p>Keranjang masih kosong</p>
          <p className="muted">Pilih produk untuk mulai transaksi.</p>
        </div>
      ) : (
        <ul className="cart-lines" inert={busy}>
          {lines.map((line) => (
            <li key={line.product.id}>
              <div className="cart-line-main">
                <strong>{line.product.name}</strong>
                <span className="muted">
                  <Rupiah value={line.product.price_idr} /> x {line.quantity}
                </span>
              </div>
              <div className="cart-line-actions">
                <span><Rupiah value={line.product.price_idr * line.quantity} /></span>
                <div className="qty-group">
                  <button type="button" onClick={() => onDecrease(line.product.id)} aria-label="Kurangi">
                    −
                  </button>
                  <span>{line.quantity}</span>
                  <button
                    type="button"
                    onClick={() => onIncrease(line.product.id)}
                    aria-label="Tambah"
                  >
                    +
                  </button>
                </div>
                <button type="button" aria-label={"Hapus "+line.product.name} className="link-danger" onClick={() => onRemove(line.product.id)}>
                  <Trash2 size={17}/>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="cart-total">
        <span>Subtotal</span>
        <strong>
          <Rupiah value={cartSubtotal(lines)} />
        </strong>
      </div>
      <p className="fineprint">
        Pajak dan biaya dihitung saat pembayaran.
        {tenantId && import.meta.env.MODE !== "tablet" && (
          <AutoPrintSetting key={tenantId} tenantId={tenantId} />
        )}
      </p>

      <div className="checkout-actions">
      <Button className="btn-block btn-pay" onClick={()=>onCheckout("cash")} disabled={lines.length === 0 || busy} busy={busy}>
        <Banknote size={20}/>Tunai <kbd>F8</kbd>
      </Button>
      <Button className="btn-block btn-pay" onClick={()=>onCheckout("qris")} disabled={branchQrisOff || !lines.length || busy}>
        <QrCode size={20}/>{branchQrisOff?"Online Pay nonaktif":<>Online Pay <kbd>F9</kbd></>}
      </Button>
      </div>
    </Card>
  );
}

export function CashierScreen({
  cashier,
  products,
  categories,
  cart,
  connection,
  catalogLoading,
  catalogError,
  busy,
  checkoutError,
  onAdd,
  onDecrease,
  onRemove,
  onCheckout,
  branchQrisOff,
  onRetryCatalog,
  onOpenHistory,
  onLogout,
  monitor,
  onScanError,
}: {
  monitor: React.ReactNode;
  cashier: CashierMe;
  products: Product[];
  categories: Category[];
  cart: CartLine[];
  connection: "online" | "offline";
  catalogLoading: boolean;
  catalogError: string | null;
  busy: boolean;
  checkoutError: string | null;
  onAdd: (product: Product) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  branchQrisOff: boolean;
  onCheckout: (method:"cash"|"qris") => void;
  onRetryCatalog: () => void;
  onOpenHistory: () => void;
  onLogout: () => void;
  onScanError: (message: string) => void;
}) {
  const [categoryId, setCategoryId] = useState<string>("all");
  const [updateRequest,requestUpdate]=useState(0)
  const favoriteKey="omz-favorites:"+cashier.tenant.id+":"+(cashier.branch?.id??"all")
  const [favorites,setFavorites]=useState<string[]>([])
  useEffect(()=>{
    try{
      const saved:unknown=JSON.parse(localStorage.getItem(favoriteKey)??"[]")
      setFavorites(Array.isArray(saved)?saved.filter(i=>typeof i==="string"):[])
    }catch{setFavorites([])}
  },[favoriteKey])
  function toggleFavorite(id:string){
    const next=favorites.includes(id)?favorites.filter(i=>i!==id):[...favorites,id]
    setFavorites(next)
    try{localStorage.setItem(favoriteKey,JSON.stringify(next))}catch{onScanError("Favorit hanya tersedia selama sesi ini.")}
  }
  const searchRef = useRef<HTMLInputElement>(null);
  const [list, setList] = useState(false);
  const [search, setSearch] = useState("");
  const productsRef = useRef(products);
  const onAddRef = useRef(onAdd);
  const onScanErrorRef = useRef(onScanError);
  const scannerRef = useRef<ScannerBuffer | null>(null);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    onAddRef.current = onAdd;
    onScanErrorRef.current = onScanError;
  }, [onAdd, onScanError]);

  if (!scannerRef.current) scannerRef.current = createScannerBuffer();

  useEffect(() => {
    const handleCode = (code: string) => {
      const list = productsRef.current;
      const needle = code.trim().toLowerCase();
      const found =
        list.find((product) => product.id.toLowerCase() === needle) ??
        list.find((product) => product.name.toLowerCase() === needle) ??
        list.find((product) => product.sku?.toLowerCase() === needle) ??
        list.find((product) => product.barcode?.toLowerCase() === needle);
      if (found) {
        onAddRef.current(found);
        return;
      }
      onScanErrorRef.current(`Produk tidak ditemukan untuk kode: ${code}`);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "F2") {
        event.preventDefault();
        searchRef.current?.select();
        return;
      }
      if(event.key==="F8"||event.key==="F9"){
        event.preventDefault()
        if(!event.repeat) document.querySelector<HTMLButtonElement>(event.key==="F8"?".checkout-actions button:first-child:enabled":".checkout-actions button:last-child:enabled")?.focus()
        return
      }
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const scanner = scannerRef.current!;
      if (event.key === "Enter") {
        const code = scanner.enter();
        if (code) {
          event.preventDefault();
          handleCode(code);
        }
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        scanner.feed(event.key);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filtered = products.filter((product) => {
    const matchesCategory = categoryId === "all" || (categoryId==="favorites" && favorites.includes(product.id)) || product.category_id === categoryId;
    const needle = search.trim().toLowerCase();
    const matchesSearch =
      !needle ||
      product.name.toLowerCase().includes(needle) ||
      product.sku?.toLowerCase().includes(needle) ||
      product.barcode?.toLowerCase().includes(needle);
    return matchesCategory && matchesSearch;
  });

  const branch = cashier.branch as Branch | null;

  return (
    <div className="cashier-layout">
      <div style={{maxHeight:"48vh",overflowY:"auto"}}>
      <header className="pos-header">
        <MotionLogo className="pos-logo"/>
        <div className="pos-store">
          <Store size={19}/>
          <div><strong>{branch?.name ?? cashier.tenant.name}</strong><small>{cashier.tenant.name}</small></div>
        </div>
        <div className="pos-context">
          <span className={connection === "online" ? "network connected" : "network"}>{connection === "online" ? "Online" : "Offline"}</span>
          <span className="cashier-user"><UserRound size={17}/><span>{cashier.user?.email ?? cashier.role}</span></span>
        </div>
        <div className="pos-actions">
          <Button disabled={busy} variant="ghost" onClick={()=>requestUpdate(x=>x+1)}>Cek update</Button>
          <Button disabled={busy} variant="secondary" onClick={onOpenHistory}><Clock3 size={17}/>Riwayat</Button>
          <Button disabled={busy} variant="ghost" onClick={onLogout}><LogOut size={17}/>Keluar</Button>
        </div>
      </header>
      <HolidayNotice staff/>
      </div>

      <div className="pos-workspace">
        <section className="pos-products">
          <div className="catalog-heading">
            <h1>Katalog produk</h1>
            <span>{filtered.length} produk</span>
            <div className="view-switch" role="group" aria-label="Tampilan produk">
              <button aria-label="Kotak" title="Kotak" aria-pressed={!list} onClick={()=>setList(false)}><Grid2X2 size={18}/></button>
              <button aria-label="Daftar" title="Daftar" aria-pressed={list} onClick={()=>setList(true)}><List size={19}/></button>
            </div>
          </div>
          <label className="search-field">
            <Search size={20}/>
            <input ref={searchRef} type="search" value={search} aria-label="Cari produk"
              onChange={event=>setSearch(event.target.value)}
              onKeyDown={event=>{
                if(event.key==="Enter" && filtered.length===1 && !busy){
                  event.preventDefault();onAdd(filtered[0]);setSearch("");
                }
              }}
              placeholder="Cari nama produk, SKU, atau pindai barcode" autoComplete="off"/>
            <kbd>F2</kbd>
          </label>
          <div className="category-chips" role="tablist" aria-label="Kategori">
            <button
              type="button"
              role="tab"
              aria-selected={categoryId === "all"}
              className={`chip ${categoryId === "all" ? "chip-active" : ""}`}
              onClick={() => setCategoryId("all")}
            >
              Semua
            </button>
            <button type="button" role="tab" aria-selected={categoryId==="favorites"} className={categoryId==="favorites"?"chip chip-active":"chip"} onClick={()=>setCategoryId("favorites")}>★ Favorit</button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={categoryId === category.id}
                className={`chip ${categoryId === category.id ? "chip-active" : ""}`}
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
          </div>

          {catalogError ? (
            <Alert tone="error">
              {catalogError}{" "}
              <Button variant="ghost" onClick={onRetryCatalog}>
                Coba lagi
              </Button>
            </Alert>
          ) : null}

          {catalogLoading ? <div className="skeleton-grid" aria-label="Memuat produk" /> : null}

          {!catalogLoading && !catalogError && filtered.length === 0 ? (
            <div className="empty">
              <p>{categoryId==="favorites"&&!favorites.length?"Belum ada favorit":"Produk tidak ditemukan."}</p>
              <p className="muted">{categoryId==="favorites"&&!favorites.length?"Pilih bintang pada produk untuk menyimpannya di sini.":"Coba kata kunci lain atau pindai barcode."}</p>
            </div>
          ) : null}

          <div className={list ? "product-grid list-view" : "product-grid"}>
            {filtered.map((product) => {
              const inCart = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
              const category = categories.find(c => c.id === product.category_id)?.name;
              const ProductIcon = /minum|kopi|teh|drink/i.test(category ?? "") ? Coffee : /makan|snack/i.test(category ?? "") ? Utensils : Package;
              const unavailable = !product.is_available;
              const limit = product.track_stock ? product.stock_quantity : null;
              const soldOut = limit !== null && Number(limit) <= 0;
              const low=limit!==null && !soldOut && limit<=5
              const favorite=favorites.includes(product.id)
              return (
                <div className="product-wrap" key={product.id}>
                <button
                  type="button"
                  className={`product-card ${inCart ? "selected" : ""}`}
                  disabled={busy || unavailable || soldOut || inCart >= Math.min(99, limit ?? 99)}
                  onClick={() => onAdd(product)}
                >
                  <span className="product-photo"><ProductIcon size={21}/></span>
                  <span className="product-category">{low?<b style={{color:"#974500"}}>Stok menipis · {limit}</b>:category || product.sku || "Umum"}</span>
                  <strong className="product-name">{product.name}</strong>
                  <span className="product-meta">{unavailable ? "Tidak tersedia" : soldOut ? "Habis" : limit !== null ? "Stok " + Math.floor(limit) : product.sku || ""}</span>
                  <strong className="product-price"><Rupiah value={product.price_idr}/></strong>
                  <span className="product-add">{inCart>0 && <span>{inCart}</span>}<Plus size={17}/></span>
                </button>
                <button type="button" className="favorite-toggle" aria-label={"Favorit "+product.name} aria-pressed={favorite} onClick={()=>toggleFavorite(product.id)}><Star size={17} fill={favorite?"currentColor":"none"}/></button>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="pos-side" aria-busy={busy}>
          <nav className="register-tools" aria-label="Operasional kasir">{monitor}</nav>
          <CartPanel
            tenantId={cashier.tenant.id}
            branchQrisOff={branchQrisOff}
            lines={cart}
            onIncrease={(productId) => {
              const line = cart.find((item) => item.product.id === productId);
              if (line) onAdd(line.product);
            }}
            onDecrease={(productId) => {
              const line = cart.find((item) => item.product.id === productId);
              if (line && line.quantity > 1) onDecrease(productId);
              else onRemove(productId);
            }}
            onRemove={onRemove}
            onCheckout={onCheckout}
            busy={busy}
          />
          {checkoutError ? <Alert tone="error">{checkoutError}</Alert> : null}
        </aside>
      </div>
      <Release request={updateRequest} blocked={busy||cart.length>0}/>
    </div>
  );
}
