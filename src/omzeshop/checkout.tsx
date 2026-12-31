"use client";
import { AccountWallet } from "./account-wallet";
import { useRef, useState } from "react";
import { requestQR } from "./pay";
import { date, rupiah, type Data } from "./model";
import { QrCode } from "lucide-react";

export function PayCode({
  store,
  sale,
  amount,
  notify,
}: {
  store: string;
  sale: string;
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
      const result = await requestQR({ store, sale, key: key.current });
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
        disabled={pending}
        className="os-primary"
        onClick={load}
      >
        <QrCode size={18} />
        {pending ? "Menyiapkan QRIS…" : "Tampilkan QRIS"} · {rupiah(amount)}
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
  run,
  notify,
}: Parameters<typeof AccountWallet>[0]) {
  const old = d.wallets?.filter((w) => w.balance > 0) ?? [];
  return (
    <section id="omzepay" className="os-panel">
      <AccountWallet d={d} run={run} notify={notify} />
      {(old.length > 0 || !!d.history?.length) && (
        <details>
          <summary>Kredit toko lama · terpisah dari akun</summary>
          {old.map((w) => (
            <p key={w.store}>
              {d.stores.find((s) => s.id === w.store)?.name ?? "Toko"} ·{" "}
              {rupiah(w.balance)}
            </p>
          ))}
          <p>
            Hanya dapat digunakan di toko asal. Kredit ini tidak dapat ditarik.
          </p>
          {!d.history ? (
            <p>Riwayat belum tersedia.</p>
          ) : !d.history.length ? (
            <p>Belum ada transaksi.</p>
          ) : (
            d.history.map((tx, i) => (
              <div className="os-row spread" key={i}>
                <span>
                  {d.stores.find((x) => x.id === tx.tenant_id)?.name || "Toko"}{" "}
                  · {tx.amount > 0 ? "Isi saldo" : "Belanja"}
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
      )}
    </section>
  );
}
