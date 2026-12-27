import { QrisPanel } from "./QrisPanel";
import logo from "../../../../public/brand/omzetara-wordmark.svg";
import { useState } from "react";
import type { Order } from "../types/api";
import {
  canPayCash,
  changeAmount,
  validateCashPayment,
} from "../lib/pos/checkout";
import { Button, Card, Alert, Spinner, Rupiah } from "./ui";

export function CashPaymentPanel({
  order,
  busy,
  error,
  onPay,
  monitor,
  onCancel,
  split,
}: {
  split?: Pick<
    React.ComponentProps<typeof QrisPanel>,
    "onPaid" | "token" | "tenantId" | "onQr"
  >;
  monitor: React.ReactNode;
  order: Order;
  busy: boolean;
  error: string | null;
  onPay: (cashReceivedIdr: number) => void;
  onCancel: () => void;
}) {
  const [portion, setPortion] = useState(0);
  const [confirmed, confirm] = useState(false);
  const [received, setReceived] = useState("");
  const amount = received.trim() === "" ? Number.NaN : Number(received);
  const validation = validateCashPayment(order.total_idr, amount);
  const change = Number.isFinite(amount)
    ? changeAmount(order.total_idr, amount)
    : 0;
  const canSubmit = canPayCash(order.total_idr, amount) && !busy;

  if (portion && split)
    return (
      <QrisPanel
        {...split}
        order={order}
        monitor={monitor}
        cashPortion={portion}
        onLeave={onCancel}
      />
    );
  const eligible =
    split &&
    order.source !== "self_order" &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    order.total_idr - amount >= 100;
  return (
    <main className="payment-page">
      <Card className="payment-card">
        <div className="qr-top">
          <img src={logo} width="146" alt="OMZETARA" />
          {monitor}
        </div>

        <h1>Lunasi tunai</h1>
        <p className="muted">Pesanan {order.order_number}</p>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="total-box">
          <span>Total pesanan</span>
          <strong>
            <Rupiah value={order.total_idr} />
          </strong>
        </div>

        <label className="field">
          <span>Uang diterima (Rp)</span>
          {split && order.source !== "self_order" && (
            <small>
              Masukkan sebagian nominal untuk membayar sisanya lewat QRIS.
            </small>
          )}
          <input
            type="number"
            min={split ? 1 : order.total_idr}
            step="1"
            inputMode="numeric"
            autoFocus
            value={received}
            onChange={(event) => {
              confirm(false);
              setReceived(event.target.value);
            }}
            placeholder="0"
            disabled={busy}
          />
        </label>

        {Number.isFinite(amount) && amount >= order.total_idr ? (
          <div className="change-box">
            <span>Kembalian</span>
            <strong>
              <Rupiah value={change} />
            </strong>
          </div>
        ) : null}

        <div className="quick-cash">
          {Array.from(
            new Set([
              order.total_idr,
              ...[5000, 10000, 20000, 50000, 100000].map(
                (unit) => Math.ceil(order.total_idr / unit) * unit,
              ),
            ]),
          )
            .sort((a, b) => a - b)
            .map((value) => (
              <button
                type="button"
                key={value}
                disabled={busy}
                onClick={() => {
                  confirm(false);
                  setReceived(String(value));
                }}
              >
                {value === order.total_idr ? (
                  "Uang pas"
                ) : (
                  <Rupiah value={value} />
                )}
              </button>
            ))}
        </div>
        {eligible ? (
          <div className="change-box" style={{ display: "grid", gap: 10 }}>
            <strong>
              Sisa QRIS <Rupiah value={order.total_idr - amount} />
            </strong>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />{" "}
              Saya sudah menerima tunai <Rupiah value={amount} />
            </label>
            <Button
              disabled={busy || !confirmed}
              onClick={() => setPortion(amount)}
            >
              Lanjutkan dengan QRIS
            </Button>
          </div>
        ) : received && validation ? (
          <p className="field-error">{validation}</p>
        ) : null}

        <Button
          className="btn-block btn-pay"
          onClick={() => onPay(amount)}
          disabled={!canSubmit}
          busy={busy}
        >
          {busy ? (
            <>
              <Spinner /> Memproses...
            </>
          ) : (
            "Lunasi tunai"
          )}
        </Button>
        <Button
          variant="ghost"
          className="btn-block"
          onClick={onCancel}
          disabled={busy}
        >
          Simpan sebagai belum lunas
        </Button>

        <p className="fineprint">
          Pastikan uang tunai sudah diterima sebelum mengonfirmasi.
        </p>
      </Card>
    </main>
  );
}
