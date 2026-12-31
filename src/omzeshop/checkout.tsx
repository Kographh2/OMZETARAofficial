"use client";
import { AccountWallet } from "./account-wallet";
import { useRef, useState } from "react";
import { requestQR } from "./pay";
import { date, rupiah, type Data } from "./model";
import { PayTicket } from "@/components/pay-ticket";

export function PayCode({
  method,
  store,
  sale,
  amount,
  notify,
}: {
  method: string;
  store: string;
  sale: string;
  amount: number;
  notify: (s: string) => void;
}) {
  const [code, set] = useState<Parameters<typeof PayTicket>[0] | null>(null),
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
      const image =
        result.channel === "QRIS"
          ? await import("qrcode").then((q) =>
              q.toDataURL(result.code, {
                margin: 4,
                width: 480,
                errorCorrectionLevel: "M",
              }),
            )
          : undefined;
      set({ ...result, image, live: true });
    } catch {
      notify("Tagihan belum tampil. Periksa koneksi dan coba lagi.");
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
        {pending
          ? "Menyiapkan…"
          : method === "qris"
            ? "Tampilkan QRIS"
            : "Tampilkan kode " +
              (method === "alfamart" ? "Alfamart" : "Indomaret")}{" "}
        · {rupiah(amount)}
      </button>
    );
  return (
    <>
      <PayTicket {...code} />
      {code.image && (
        <a download="OMZESHOP-QRIS.png" href={code.image}>
          Simpan QRIS
        </a>
      )}
    </>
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
