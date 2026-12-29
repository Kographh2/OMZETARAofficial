import {ScreenScan} from "./ScreenScan"
declare const __MENU_BASE__:string
import {Advance,usePoints} from "./CustomerTools"
import {PointTools} from "../../../../src/components/point-tools"
import {ReceiptLogo} from "../../../../src/components/receipt-logo"
import {PaidMotion} from "../../../../src/components/paid-motion"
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
  mid,token,order,celebrate,
  ticket,
  cashier,
  onNew,
  onHistory,
}: {
  celebrate?:boolean;mid?:string;token:string;order: Order;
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
  const [ready,prepared]=useState("")
  const [printError, setPrintError] = useState("");
  const tenant = cashier.tenant.id;
  useEffect(() => {
    if (import.meta.env.MODE === "tablet" || (order.paid_at && ready!==order.id)) return;
    const frame = window.setTimeout(async () => {
      if (shouldPrint(order, lastSettlement(), autoPrintEnabled(tenant))) {
        await Promise.allSettled(Array.from(document.querySelectorAll<HTMLImageElement>("#receipt-print img")).map(img=>img.decode()))
        if(document.getElementById("receipt-print"))setPrintError(printReceipt());
      }
    },celebrate?2100:0);
    return () => clearTimeout(frame);
  }, [order, tenant,ready,celebrate]);
  const cashReceived =
    payment?.metadata && typeof payment.metadata.cash_received_idr === "number"
      ? Number(payment.metadata.cash_received_idr)
      : null;
  const change = cashReceived !== null ? Math.max(0, cashReceived - (split?.cash ?? order.total_idr)) : null;
  const method = split ? "Tunai + QRIS" : payment?.payment_method ?? "cash";
  const paid = Boolean(order.paid_at);

  return (
    <main className="receipt-page">
      {celebrate&&paid&&<PaidMotion/>}
      <div className="receipt-toolbar no-print">
        <Button variant="secondary" onClick={onHistory}>
          Riwayat
        </Button>
        <Button variant="primary" onClick={onNew}>
          Transaksi baru
        </Button>
        <Button variant="ghost" disabled={paid&&ready!==order.id} onClick={() => setPrintError(printReceipt())}>
          Cetak struk
        </Button>
      </div>

      {printError && <p role="alert" className="no-print">{printError}</p>}
      <Card id="receipt-print" className="receipt">
        <div style={{textAlign:"center",paddingBlock:10}}>
          <ReceiptLogo url={cashier.logoUrl} fallback={logo} name={cashier.tenant.name}/>
          <h2 style={{margin:0,fontSize:20}}>{cashier.tenant.name}</h2>
          <div>{cashier.branch?.name}</div>
        </div>
        <div style={{borderBlock:"1px dashed",paddingBlock:10}}>
        <b>{order.order_number}</b>
        <div>{order.source==="self_order"?"Pesanan online":"Kasir"} · {method.toUpperCase()}</div>
        <div>{formatDateTime(order.created_at)} · {paid?"LUNAS":order.status}</div>
        </div>
        {ticket&&<h2>Antrean {ticket}</h2>}


        <table className="receipt-table">
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={{width:"3ch",verticalAlign:"top"}}>{item.quantity}×</td><td style={{textAlign:"left",overflowWrap:"anywhere"}}>
                  {item.product_name ?? "Produk"}
                </td>
                <td>
                  <Rupiah value={item.total_idr} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{borderBlock:"1px dashed",paddingBlock:6}}>{items.reduce((n,i)=>n+Number(i.quantity),0)} item</p>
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

        <p style={{textAlign:"center",marginTop:12}}>Terima kasih atas kunjungan Anda.</p>
        {payment?.paid_at ? <p>Dibayar pada: {formatDateTime(payment.paid_at)}</p> : null}

        {paid&&<PointTools key={order.id} onReady={prepared} scanner={read=><ScreenScan auth={{mid,token,tenantId:cashier.tenant.id}} kind="member" read={read}/>} call={call} base={__MENU_BASE__} oid={order.id}/>}
        {paid&&order.source==="self_order"&&payment?.metadata?.counter_only===true&&<Advance auth={{token,tenantId:cashier.tenant.id}} num={order.order_number} id={order.id} initial={order.status}/>}
        <p className="fineprint" style={{textAlign:"center"}}>Urusan jualan, beres. · OMZETARA</p>
      </Card>
    </main>
  );
}
