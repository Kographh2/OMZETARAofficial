"use client";
import { Promotion } from "./queue-board";
import {PayLogo} from "./pay-ticket"
import { QrisItems, type DisplayLine } from "./qris-items";
import "./qris-stage.css";

export type QrisSale = {
  lines?: DisplayLine[];
  total?: number;
  amount?: number;
  cash?: number;
  image?: string;
  sandbox?: boolean;
  seconds: number;
};

export function QrisStage({ playlist, promo, sale }: {
  playlist?: string[];
  promo?: string;
  sale?: QrisSale;
}) {
  const timedOut = sale?.image && !(sale.seconds > 0);
  return (
    <div className={sale ? "qstage checkout" : "qstage standby"}>
      <aside aria-label="Promosi toko">
        <Promotion playlist={playlist} promo={promo} />
      </aside>
      {sale ? <>
        {sale.lines?.length && sale.total != null ?
          <QrisItems lines={sale.lines} total={sale.total} cash={sale.cash} due={sale.amount ?? sale.total} />
          : <div className="qstage-wait">Rincian pesanan belum tersedia</div>}
        <section className="qstage-pay" aria-label="Pembayaran QRIS">
          {timedOut ? <strong>Kode kedaluwarsa. Tunggu konfirmasi kasir.</strong>
          : !sale.image || sale.amount == null ? <strong>Menyiapkan QRIS…</strong>
          : <>
            <PayLogo code="QRIS"/>
            <h1>Rp{sale.amount.toLocaleString("id-ID")}</h1>
            {sale.sandbox && <b>SANDBOX · Jangan bayar dengan uang asli</b>}
            <img src={sale.image} alt="QRIS pembayaran" />
            <span>Berlaku {Math.floor(sale.seconds/60)}:{String(sale.seconds%60).padStart(2,"0")}</span>
          </>}
        </section>
      </> : <p>QRIS akan muncul saat pembayaran dimulai</p>}
    </div>
  );
}
