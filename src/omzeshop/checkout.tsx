"use client";
import { useEffect, useRef, useState } from "react";
import { requestQR } from "./pay";
import { date, rupiah, type Data } from "./model";
import { QrCode, Wallet } from "lucide-react";

export function PayCode({
  store,
  sale,
  amount,
  notify,
}: {
  store: string;
  sale?: string;
  amount: number;
  notify: (s: string) => void;
}) {
  const [code, set] = useState<{
      src: string;
      expires: string;
      amount: number;
    } | null>(null),
    [pending, wait] = useState(false);
  const key = useRef("");
  async function load() {
    wait(true);
    try {
      key.current ||= crypto.randomUUID();
      const result = await requestQR(
        sale
          ? { store, sale, key: key.current }
          : { store, key: key.current, amount },
      );
      if ("error" in result) {
        notify(result.error);
        return;
      }
      const qr = await import("qrcode");
      const src = await qr.toDataURL(result.qr, {
        margin: 4,
        width: 480,
        errorCorrectionLevel: "M",
      });
      set({ src, amount: result.amount, expires: result.expires });
    } catch {
      notify("QRIS belum tampil. Periksa koneksi dan coba lagi.");
    } finally {
      wait(false);
    }
  }
  if (!code)
    return (
      <button
        type="button"
        disabled={pending || (!sale && (amount < 10000 || amount > 1000000))}
        className="os-primary"
        onClick={load}
      >
        <QrCode size={18} />
        {pending
          ? "Menyiapkan QRIS…"
          : sale
            ? "Tampilkan QRIS"
            : "Isi saldo via QRIS"}{" "}
        · {rupiah(amount)}
      </button>
    );
  return (
    <div className="os-code">
      <b>QRIS · {rupiah(code.amount)}</b>
      {Date.parse(code.expires) > Date.now() ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={code.src} alt="QRIS pembayaran" />
          <small>Berlaku sampai {date(code.expires)}</small>
          <a download="OMZESHOP-QRIS.png" href={code.src}>
            Simpan QRIS
          </a>
          <p>
            Periksa nama merchant dan nominal sebelum membayar. Menunggu
            konfirmasi penyedia.
          </p>
        </>
      ) : (
        <p>QRIS kedaluwarsa. Periksa riwayat sebelum membayar lagi.</p>
      )}
    </div>
  );
}

export function Credits({
  d,
  notify,
}: {
  d: Data;
  notify: (s: string) => void;
}) {
  const eligible = d.stores.filter(
    (s) =>
      s.id !== d.mine && d.wallets?.some((w) => w.store === s.id && w.credit),
  );
  const [chosen, pick] = useState(""),
    [amount, change] = useState(50000);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("store");
    if (id) pick(id);
  }, []);
  const shop = eligible.find((s) => s.id === chosen) || eligible[0];
  const current = d.wallets?.find((w) => w.store === shop?.id);
  return (
    <section id="omzepay" className="os-panel">
      <h2>OMZEPAY</h2>
      <p>
        Saldo dititipkan langsung ke toko yang dipilih dan hanya bisa
        dibelanjakan di toko itu. Tidak bisa diuangkan atau dipindahkan.
      </p>
      {shop ? (
        <>
          <label>
            Toko penerima
            <select value={shop.id} onChange={(e) => pick(e.target.value)}>
              {eligible.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name} · {s.city}
                </option>
              ))}
            </select>
          </label>
          <div className="os-wallet">
            <Wallet />
            <small>{shop.name}</small>
            <h2>{rupiah(current?.balance || 0)}</h2>
          </div>
          <label>
            Isi saldo · Rp10.000 sampai Rp1.000.000
            <input
              value={amount || ""}
              type="number"
              min={10000}
              max={1000000}
              onChange={(e) => change(Number(e.target.value))}
            />
          </label>
          <div className="os-row">
            {[25000, 50000, 100000].map((v) => (
              <button
                key={v}
                aria-pressed={v === amount}
                onClick={() => change(v)}
              >
                {rupiah(v)}
              </button>
            ))}
          </div>
          <PayCode
            key={shop.id + ":" + amount + ":" + current?.balance}
            store={shop.id}
            amount={amount}
            notify={notify}
          />
        </>
      ) : (
        <small>Belum ada toko yang mengaktifkan OMZEPAY.</small>
      )}
      <details>
        <summary>Riwayat OMZEPAY · semua toko</summary>
        {!d.history ? (
          <p>Riwayat belum tersedia.</p>
        ) : !d.history.length ? (
          <p>Belum ada transaksi.</p>
        ) : (
          d.history.map((tx, i) => (
            <div className="os-row spread" key={i}>
              <span>
                {d.stores.find((x) => x.id === tx.tenant_id)?.name || "Toko"} ·{" "}
                {tx.amount > 0 ? "Isi saldo" : "Belanja"}
                <br />
                <small>{date(tx.created_at)}</small>
              </span>
              <strong>
                {tx.amount > 0 ? "+" : ""}
                {rupiah(tx.amount)}
              </strong>
            </div>
          ))
        )}
      </details>
    </section>
  );
}
