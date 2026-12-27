import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./lib/api/api";
import { ApiError, installation } from "./lib/api/client";
import { cartSubtotal, type CartLine } from "./lib/pos/cart";
import { canPayCash } from "./lib/pos/checkout";
import {
  localScope,
  restore,
  Review,
  syncSale,
  type Basket,
  type Sale,
} from "./localSales";
import type { CashierMe, Product } from "./types/api";
import { Button, Card, Rupiah } from "./components/ui";

type Ledger = { parked: Basket[]; sales: Sale[] };
function read(key: string): Ledger {
  if (!key) throw new Error();
  const raw = localStorage.getItem(key);
  if (raw === null) return { parked: [], sales: [] };
  const data = JSON.parse(raw);
  if (!Array.isArray(data.parked) || !Array.isArray(data.sales))
    throw new Error();
  return data;
}

export function temporary(e: unknown) {
  return (
    e instanceof ApiError &&
    (e.status === 0 || e.status >= 500 || [408, 429].includes(e.status))
  );
}

export function useRegister(
  me: CashierMe | null,
  token: string,
  online: boolean,
) {
  const key = localScope(me);
  const [snapshot, show] = useState<{ key: string; data: Ledger }>();
  const [fault, setFault] = useState(false);
  const [running, setRunning] = useState("");
  const run = useRef<() => void>(() => {});
  function edit(change: (data: Ledger) => void) {
    try {
      const data = read(key);
      change(data);
      data.sales = [
        ...data.sales.filter((s) => !s.done),
        ...data.sales.filter((s) => s.done).slice(0, 30),
      ];
      localStorage.setItem(key, JSON.stringify(data));
      show({ key, data });
      setFault(false);
      return true;
    } catch {
      setFault(true);
      return false;
    }
  }
  function enqueue(sale: Sale) {
    const ok = edit((data) => {
      if (!data.sales.some((s) => s.id === sale.id)) data.sales.unshift(sale);
    });
    if (ok) run.current();
    return ok;
  }
  useEffect(() => {
    if (!key || !me?.branch || !token) return;
    const tenant = me.tenant.id,
      branch = me.branch.id;
    let live = true,
      working = false;
    const active = () =>
      live &&
      installation?.tenant_id === tenant &&
      installation.branch_id === branch;
    setRunning("");
    async function tick() {
      if (working || !live) return;
      working = true;
      try {
        const data = read(key);
        show({ key, data });
        if (!online || !active()) return;
        for (const sale of [...data.sales].reverse()) {
          if (
            !active() ||
            sale.done ||
            sale.next === null ||
            sale.next > Date.now()
          )
            continue;
          setRunning(sale.id);
          const save = () => {
            if (
              !edit((book) => {
                const index = book.sales.findIndex((s) => s.id === sale.id);
                if (index < 0) throw new Error();
                book.sales[index] = structuredClone(sale);
              })
            )
              throw new Error();
          };
          sale.attempts++;
          let message = "Tunai terkonfirmasi";
          sale.next = 0;
          try {
            await syncSale(api, sale, token, tenant, branch, save, active);
          } catch (e) {
            message =
              e instanceof Review || e instanceof ApiError
                ? e.message
                : "Gagal menyinkronkan.";
            sale.next = null;
            if (temporary(e))
              sale.next =
                Date.now() +
                Math.min(300000, 5000 * 2 ** Math.min(6, sale.attempts - 1));
          }
          if (!live) return;
          sale.log = [{ at: Date.now(), message }, ...sale.log].slice(0, 10);
          save();
        }
      } catch {
        if (live) setFault(true);
      } finally {
        working = false;
        if (live) setRunning("");
      }
    }
    run.current = tick;
    void tick();
    const timer = setInterval(tick, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [key, token, online]);
  const data =
    snapshot?.key === key ? snapshot.data : { parked: [], sales: [] };
  return {
    ...data,
    running,
    fault,
    edit,
    enqueue,
    retry(id: string) {
      if (
        edit((book) => {
          const sale = book.sales.find((s) => s.id === id);
          if (sale && !sale.done) sale.next = 0;
        })
      )
        run.current();
    },
  };
}

const time = (at: number) =>
  new Date(at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
export function RegisterTools({
  book,
  cart,
  products,
  busy,
  replace,
  basket,
}: {
  book: ReturnType<typeof useRegister>;
  cart: CartLine[];
  products: Product[];
  busy: boolean;
  replace: (cart: CartLine[], notice: string, notes?: string) => void;
  basket: () => Basket;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, report] = useState("");
  const pending = book.sales.filter((s) => !s.done);
  const review = pending.filter(
    (s) => s.next === null && s.id !== book.running,
  );
  return (
    <>
      <button
        className="monitor-toggle"
        disabled={busy}
        onClick={() => {
          report("");
          dialog.current?.showModal();
        }}
      >
        Parkir ({book.parked.length}) · Tunai tertunda ({pending.length})
        {book.fault
          ? " · Gagal menyimpan"
          : book.running
            ? " · Sinkronisasi…"
            : review.length
              ? " · Perlu diperiksa"
              : ""}
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          aria-label="Transaksi lokal"
          style={{
            width: 540,
            maxWidth: "92vw",
            maxHeight: "80vh",
            border: "1px solid #ccd5dc",
            borderRadius: 10,
            color: "var(--navy)",
          }}
        >
          <Button variant="ghost" onClick={() => dialog.current?.close()}>
            Tutup
          </Button>
          <h2>Keranjang parkir</h2>
          {book.fault && (
            <p role="alert">
              Penyimpanan lokal bermasalah. Periksa ruang perangkat.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <Button
            disabled={!cart.length || busy}
            onClick={() => {
              if (book.edit((data) => data.parked.unshift(basket()))) {
                replace([], "Keranjang diparkir di perangkat ini.");
                dialog.current?.close();
              }
            }}
          >
            Parkir keranjang aktif
          </Button>
          {!book.parked.length && <p>Belum ada keranjang parkir.</p>}
          {book.parked.map((b) => (
            <section key={b.id}>
              <p>
                {time(b.at)} · <Rupiah value={b.total} /> ·{" "}
                {b.lines.map((l) => l.quantity + " × " + l.name).join(", ")}
              </p>
              {b.notes && <p>Dapur · {b.notes}</p>}
              <Button
                disabled={!!cart.length || busy}
                onClick={() => {
                  try {
                    const lines = restore(b, products);
                    if (
                      book.edit((d) => {
                        d.parked = d.parked.filter((p) => p.id !== b.id);
                      })
                    ) {
                      replace(
                        lines,
                        cartSubtotal(lines) !== b.total
                          ? "Harga berubah. Periksa total baru."
                          : "Keranjang dilanjutkan.",
                        b.notes,
                      );
                      dialog.current?.close();
                    }
                  } catch (e) {
                    report((e as Error).message);
                  }
                }}
              >
                Lanjutkan
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  if (window.confirm("Hapus keranjang parkir ini?"))
                    book.edit((d) => {
                      d.parked = d.parked.filter((p) => p.id !== b.id);
                    });
                }}
              >
                Hapus
              </Button>
            </section>
          ))}
          <h2>Riwayat sinkronisasi tunai</h2>
          <p>
            Data lokal kasir ini. Jangan hapus data aplikasi selama ada
            transaksi tertunda.
          </p>
          {!book.sales.length && <p>Belum ada transaksi lokal.</p>}
          {book.sales.map((s) => (
            <section
              key={s.id}
              style={{ borderTop: "1px solid #ddd", paddingBlock: 12 }}
            >
              <strong>
                {s.number || s.id.slice(-8)} · <Rupiah value={s.total} /> ·{" "}
                {s.done
                  ? "Terkonfirmasi"
                  : book.running === s.id
                    ? "Mengirim…"
                    : s.next === null
                      ? "Perlu diperiksa"
                      : "Menunggu sinkronisasi"}
              </strong>
              <p>
                {time(s.at)} · Diterima <Rupiah value={s.received} /> · Kembali{" "}
                <Rupiah value={s.received - s.total} />
              </p>
              <p>
                {s.lines.map((l) => l.quantity + " × " + l.name).join(", ")}
              </p>
              {s.notes && <p>Dapur · {s.notes}</p>}
              {s.log.length > 0 && (
                <details>
                  <summary>
                    {s.attempts} percobaan · {s.log[0].message}
                  </summary>
                  {s.log.map((l, i) => (
                    <p key={i}>
                      {time(l.at)} WIB · {l.message}
                    </p>
                  ))}
                </details>
              )}
              {!s.done && (
                <Button
                  disabled={!!book.running || !navigator.onLine}
                  onClick={() => book.retry(s.id)}
                >
                  Coba lagi
                </Button>
              )}
            </section>
          ))}
        </dialog>,
        document.body,
      )}
    </>
  );
}

export function PendingCash({
  total,
  save,
  cancel,
  error,
}: {
  total: number;
  save: (amount: number) => void;
  cancel: () => void;
  error: string | null;
}) {
  const [value, setValue] = useState("");
  const amount = Number(value);
  return (
    <main className="payment-page">
      <Card className="payment-card">
        <h1>Tunai offline</h1>
        <p>
          Server tidak terhubung. Total sementara dari katalog. Transaksi
          disimpan di perangkat dan belum lunas sampai server mengonfirmasi.
        </p>
        <div className="total-box">
          Total sementara <Rupiah value={total} />
        </div>
        <label className="field">
          Uang diterima (Rp)
          <input
            autoFocus
            type="number"
            min={total}
            step={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <Button variant="ghost" onClick={() => setValue(String(total))}>
          Uang pas
        </Button>
        {canPayCash(total, amount) && (
          <p>
            Kembalian <Rupiah value={amount - total} />
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <Button
          disabled={!canPayCash(total, amount)}
          onClick={() => save(amount)}
        >
          Uang sudah diterima · Simpan tertunda
        </Button>
        <Button variant="ghost" onClick={cancel}>
          Kembali ke keranjang
        </Button>
      </Card>
    </main>
  );
}
