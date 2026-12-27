import {ScreenScan} from "./ScreenScan"
declare const __MENU_BASE__:string
import {Advance,usePoints} from "./CustomerTools"
import {PointTools} from "../../../../src/components/point-tools"
import logo from "../../../../public/brand/omzetara-wordmark.svg";
import type { CashierMe, Order } from "../types/api";
import { formatDateTime } from "../lib/format";
import { Button, Card, Rupiah } from "./ui";
import { useEffect, useState } from "react";
import { autoPrintEnabled, lastSettlement, settlementTrigger, splitAmounts } from "../lib/pos/receipt";

const shouldPrint = settlementTrigger(lastSettlement());

function printReceipt() {
  try {
    window.print();
    return "";
  } catch {
    return "Dialog cetak gagal dibuka. Periksa printer lalu pilih Cetak struk.";
  }
}

export function ReceiptView({
  mid,token,order,
  ticket,
  cashier,
  onNew,
  onHistory,
}: {
  mid?:string;token:string;order: Order;
  ticket?: string;
  cashier: CashierMe;
  onNew: () => void;
  onHistory: () => void;
}) {
  const call=usePoints(token,cashier.tenant.id)
  const items = order.items ?? [];
  const payments = order.payments ?? [];
  const payment = payments.find((row) => row.status === "paid") ?? payments[0];
  const split = order.paid_at ? splitAmounts(payment) : null;
  const [printError, setPrintError] = useState("");
  const tenant = cashier.tenant.id;
  useEffect(() => {
    if (import.meta.env.MODE === "tablet") return;
    const frame = requestAnimationFrame(() => {
      if (shouldPrint(order, lastSettlement(), autoPrintEnabled(tenant))) {
        setPrintError(printReceipt());
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [order, tenant]);
  const cashReceived =
    payment?.metadata && typeof payment.metadata.cash_received_idr === "number"
      ? Number(payment.metadata.cash_received_idr)
      : null;
  const change = cashReceived !== null ? Math.max(0, cashReceived - (split?.cash ?? order.total_idr)) : null;
  const method = split ? "Tunai + QRIS" : payment?.payment_method ?? "cash";
  const paid = Boolean(order.paid_at);

  return (
    <main className="receipt-page">
      <div className="receipt-toolbar no-print">
        <Button variant="secondary" onClick={onHistory}>
          Riwayat
        </Button>
        <Button variant="primary" onClick={onNew}>
          Transaksi baru
        </Button>
        <Button variant="ghost" onClick={() => setPrintError(printReceipt())}>
          Cetak struk
        </Button>
      </div>

      {printError && <p role="alert" className="no-print">{printError}</p>}
      <Card id="receipt-print" className="receipt">
        <div className="receipt-head">
          <div>
            <img src={logo} width="136" alt="OMZETARA"/>
            <small>{cashier.tenant.name}</small>
          </div>
          <div>
            <strong>Struk</strong>
            <small>{cashier.branch?.name ?? "-"}</small>
          </div>
        </div>

        <h2 style={{borderBlock:"1px dashed currentColor",paddingBlock:10,letterSpacing:1}}>{order.order_number}</h2>
        {paid&&<strong style={{display:"inline-block",padding:"4px 10px",border:"2px solid currentColor",letterSpacing:2}}>LUNAS · {method.toUpperCase()}</strong>}
        {ticket&&<h2>Antrean {ticket}</h2>}
        <p className="muted">
          {formatDateTime(order.created_at)} • {paid ? "Lunas" : order.status}
        </p>

        <table className="receipt-table">
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.quantity} x {item.product_name ?? item.product_id}
                </td>
                <td>
                  <Rupiah value={item.total_idr} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="receipt-totals">
          <div>
            <span>Subtotal</span>
            <span>
              <Rupiah value={order.subtotal_idr} />
            </span>
          </div>
          {order.discount_idr > 0 ? (
            <div>
              <span>Diskon</span>
              <span>
                -<Rupiah value={order.discount_idr} />
              </span>
            </div>
          ) : null}
          {order.tax_idr > 0 ? (
            <div>
              <span>Pajak</span>
              <span>
                <Rupiah value={order.tax_idr} />
              </span>
            </div>
          ) : null}
          {order.service_idr > 0 ? (
            <div>
              <span>Service</span>
              <span>
                <Rupiah value={order.service_idr} />
              </span>
            </div>
          ) : null}
          {Number(order.platform_fee_idr)>0 && <div><span>Biaya platform</span><Rupiah value={Number(order.platform_fee_idr)}/></div>}
          <div className="receipt-total">
            <span>Total</span>
            <strong>
              <Rupiah value={order.total_idr} />
            </strong>
          </div>
          {split && <>
            <div><span>Tunai</span><Rupiah value={split.cash} /></div>
            <div><span>QRIS</span><Rupiah value={split.qris} /></div>
          </>}
          {cashReceived !== null ? (
            <div>
              <span>Tunai diterima</span>
              <span>
                <Rupiah value={cashReceived} />
              </span>
            </div>
          ) : null}
          {change !== null ? (
            <div>
              <span>Kembalian</span>
              <span>
                <Rupiah value={change} />
              </span>
            </div>
          ) : null}
        </div>

        <p>
          Metode pembayaran: <strong>{method}</strong>
        </p>
        {payment?.paid_at ? <p>Dibayar pada: {formatDateTime(payment.paid_at)}</p> : null}

        {paid&&<PointTools scanner={read=><ScreenScan auth={{mid,token,tenantId:cashier.tenant.id}} kind="member" read={read}/>} call={call} base={__MENU_BASE__} oid={order.id}/>}
        {paid&&order.source==="self_order"&&payment?.metadata?.counter_only===true&&<Advance auth={{token,tenantId:cashier.tenant.id}} num={order.order_number} id={order.id} initial={order.status}/>}
        <p className="fineprint">Terima kasih sudah berbelanja. Sampai jumpa lagi!</p>
      </Card>
    </main>
  );
}
