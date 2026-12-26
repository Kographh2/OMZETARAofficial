import type { Order } from "../types/api";
import { formatDateTime } from "../lib/format";
import { Button, Card, Alert, Spinner, Rupiah } from "./ui";

export function HistoryScreen({
  orders,
  loading,
  error,
  onRetry,
  onSelect,
  onPay,
  onBack,
}: {
  orders: Order[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelect: (orderId: string) => void;
  onPay: (order: Order,method:"cash"|"qris") => void;
  onBack: () => void;
}) {
  return (
    <main className="history-page">
      <header className="sub-header">
        <div>
          <h1>Riwayat transaksi</h1>
          <p className="muted">Transaksi di cabang kasir yang aktif.</p>
        </div>
        <Button variant="ghost" onClick={onBack}>
          Kembali ke kasir
        </Button>
      </header>

      {error ? (
        <Alert tone="error">
          {error}{" "}
          <Button variant="ghost" onClick={onRetry}>
            Coba lagi
          </Button>
        </Alert>
      ) : null}

      {loading ? (
        <div className="empty">
          <Spinner label="Memuat transaksi..." />
        </div>
      ) : null}

      {!loading && !error && orders.length === 0 ? (
        <Card>
          <div className="empty">
            <p>Belum ada transaksi.</p>
            <p className="muted">Transaksi yang Anda buat akan muncul di sini.</p>
          </div>
        </Card>
      ) : null}

      {!loading && !error && orders.length > 0 ? (
        <div className="history-list">
          {orders.map((order) => (
            <div key={order.id} className="history-row">
              <button
                type="button"
                className="history-open"
                onClick={() => onSelect(order.id)}
              >
                <span>
                  <strong>{order.order_number}</strong>
                  <small>{formatDateTime(order.created_at)}</small>
                </span>
                <span>
                  <Rupiah value={order.total_idr} />
                </span>
              </button>
              {order.paid_at ? (
                <span className="status-pill status-online">Lunas</span>
              ) : order.status === "cancelled" ? (
                <span className="status-pill">Dibatalkan</span>
              ) : (
                order.source==="self_order"?<span>Periksa di pesanan online</span>:<div className="history-pay"><Button variant="secondary" onClick={()=>onPay(order,"cash")}>Tunai</Button><Button onClick={()=>onPay(order,"qris")}>QRIS</Button></div>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </main>
  );
}
