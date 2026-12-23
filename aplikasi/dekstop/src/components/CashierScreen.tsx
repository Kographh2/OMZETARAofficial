import { useEffect, useRef, useState } from "react";
import type { CartLine } from "../lib/pos/cart";
import { canAdd, cartCount, cartSubtotal } from "../lib/pos/cart";
import type { ScannerBuffer } from "../lib/pos/scanner";
import { createScannerBuffer } from "../lib/pos/scanner";
import type { Branch, Category, CashierMe, Product } from "../types/api";
import { Button, Card, Alert, Rupiah } from "./ui";

export function CartPanel({
  lines,
  onIncrease,
  onDecrease,
  onRemove,
  onCheckout,
  busy,
}: {
  lines: CartLine[];
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onCheckout: () => void;
  busy: boolean;
}) {
  return (
    <Card className="cart-panel">
      <div className="cart-head">
        <h2>Keranjang</h2>
        <span className="pill">{cartCount(lines)} item</span>
      </div>

      {lines.length === 0 ? (
        <div className="empty">
          <p>Keranjang masih kosong.</p>
          <p className="muted">Pilih produk untuk mulai transaksi.</p>
        </div>
      ) : (
        <ul className="cart-lines">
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
                <button type="button" className="link-danger" onClick={() => onRemove(line.product.id)}>
                  Hapus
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
        Total akhir (pajak/service/diskon) dihitung backend saat pesanan dibuat.
      </p>

      <Button className="btn-block btn-pay" onClick={onCheckout} disabled={lines.length === 0 || busy} busy={busy}>
        {busy ? "Memproses..." : "Bayar tunai"}
      </Button>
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
  notice,
  onAdd,
  onDecrease,
  onRemove,
  onCheckout,
  onRetryCatalog,
  onOpenHistory,
  onLogout,
  onScanError,
}: {
  cashier: CashierMe;
  products: Product[];
  categories: Category[];
  cart: CartLine[];
  connection: "online" | "offline";
  catalogLoading: boolean;
  catalogError: string | null;
  busy: boolean;
  checkoutError: string | null;
  notice: string | null;
  onAdd: (product: Product) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onCheckout: () => void;
  onRetryCatalog: () => void;
  onOpenHistory: () => void;
  onLogout: () => void;
  onScanError: (message: string) => void;
}) {
  const [categoryId, setCategoryId] = useState<string>("all");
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
    const matchesCategory = categoryId === "all" || product.category_id === categoryId;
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
      <header className="pos-header">
        <div className="pos-brand">
          <span className="brand-o small">O</span>
          <div>
            <strong>OMZETARA</strong>
            <small>{cashier.tenant.name}</small>
          </div>
        </div>
        <div className="pos-context">
          <span>
            Cabang: <strong>{branch?.name ?? "-"}</strong>
          </span>
          <span>
            Kasir: <strong>{cashier.user?.email ?? cashier.role}</strong>
          </span>
          <span className={`status-pill ${connection === "online" ? "status-online" : "status-offline"}`}>
            {connection === "online" ? "Online" : "Offline"}
          </span>
        </div>
        <div className="pos-actions">
          <Button variant="secondary" onClick={onOpenHistory}>
            Riwayat
          </Button>
          <Button variant="ghost" onClick={onLogout}>
            Keluar
          </Button>
        </div>
      </header>

      <div className="pos-workspace">
        <section className="pos-products">
          <div className="pos-toolbar">
            <label className="field search-field">
              <span>Cari produk / scan</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nama, SKU, atau barcode"
                autoComplete="off"
              />
            </label>
            <span className="scanner-hint">Scanner keyboard-wedge siap (Enter)</span>
          </div>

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
              <p>Produk tidak ditemukan.</p>
              <p className="muted">Coba kata kunci lain atau pindai barcode.</p>
            </div>
          ) : null}

          <div className="product-grid">
            {filtered.map((product) => {
              const inCart = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
              const unavailable = !product.is_available;
              const limit = product.track_stock ? product.stock_quantity : null;
              const soldOut = limit !== null && Number(limit) <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  className={`product-card ${unavailable || soldOut ? "is-disabled" : ""}`}
                  disabled={unavailable || soldOut}
                  onClick={() => onAdd(product)}
                >
                  <span className="product-photo" aria-hidden="true">
                    {unavailable ? "!" : soldOut ? "0" : (product.name.charAt(0) || "O").toUpperCase()}
                  </span>
                  <span className="product-name">{product.name}</span>
                  <span className="product-price">
                    <Rupiah value={product.price_idr} />
                  </span>
                  <span className="product-meta">
                    {unavailable
                      ? "Tersedia"
                      : soldOut
                        ? "Habis"
                        : limit !== null
                          ? `Stok ${Math.floor(Number(limit))}`
                          : "Siap pakai"}
                    {inCart > 0 ? ` • ${inCart} di keranjang` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="pos-side">
          <CartPanel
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
          {notice ? <Alert tone="info">{notice}</Alert> : null}
        </aside>
      </div>
    </div>
  );
}