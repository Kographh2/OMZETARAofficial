import {
  PayLogo,
  PayTicket,
  bankNames,
} from "../../../../src/components/pay-ticket";
import { useEffect, useState, useRef } from "react";
import { apiRequest } from "../lib/api/client";
import { api } from "../lib/api/api";
type Order = Awaited<ReturnType<typeof api.order>>;
type Ticket = {
  code: string;
  bank: string;
  expected: number;
  fee: number;
  expires: string;
  live: boolean;
};
export function OnlinePicker({
  select,
  close,
  va,
  qris,
  care,
}: {
  care?: { qris: boolean; va: boolean };
  select: (bank: string) => void;
  close: () => void;
  va: boolean;
  qris: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="release-panel" onCancel={close}>
      <small>ONLINE PAY</small>
      <h2>Pilih metode pembayaran</h2>
      <div className="oz-options">
        <button disabled={!qris} onClick={() => select("")}>
          <PayLogo code="QRIS" />
        </button>
      </div>
      {!qris && (
        <p>
          {care?.qris
            ? "QRIS sedang dalam perbaikan."
            : "QRIS belum aktif di cabang ini."}
        </p>
      )}
      <h3>Virtual Account</h3>
      {!va && (
        <p>
          {care?.va
            ? "VA sedang dalam perbaikan."
            : "VA belum aktif di cabang ini."}
        </p>
      )}
      <div className="oz-options">
        {Object.keys(bankNames).map((b) => (
          <button disabled={!va} key={b} onClick={() => select(b)}>
            <PayLogo code={b} />
          </button>
        ))}
      </div>
      <button style={{ marginTop: 18 }} onClick={close}>
        Batal
      </button>
    </dialog>
  );
}
export function VaPanel({
  order,
  bank,
  token,
  tenantId,
  onPaid,
  leave,
}: {
  order: Order;
  bank: string;
  token: string;
  tenantId: string;
  onPaid: (o: Order) => void;
  leave: () => void;
}) {
  const [ticket, set] = useState<Ticket>(),
    [error, warn] = useState(""),
    [retry, again] = useState(0);
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const next = await api.order(order.id, token, tenantId);
        if (alive && next.paid_at) onPaid(next);
      } catch {
        if (alive) warn("Belum dapat memeriksa pembayaran. Periksa jaringan.");
      }
    };
    const id = setInterval(() => {
      void poll();
    }, 4000);
    warn("");
    apiRequest<Ticket>("/v1/payments/va", {
      method: "POST",
      body: { id: order.id, bank },
      token,
      tenantId,
      idempotencyKey: "va-" + order.id,
    })
      .then((x) => {
        if (alive && x.bank === bank) set(x);
        else if (alive) warn("Bank tagihan berbeda. Periksa pesanan.");
      })
      .catch(() => {
        if (alive)
          warn("Belum dapat memuat VA. Periksa status sebelum membayar.");
      });
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [order.id, bank, token, tenantId, retry]);
  return (
    <section
      className="card"
      style={{ maxWidth: 560, padding: 28, margin: "5vh auto" }}
    >
      {ticket ? (
        <PayTicket
          channel={ticket.bank}
          code={ticket.code}
          expires={ticket.expires}
          amount={ticket.expected}
          fee={ticket.fee}
          live={ticket.live}
        />
      ) : (
        !error && <p>Menyiapkan nomor pembayaran…</p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => again((n) => n + 1)}>Periksa lagi</button>
        </p>
      )}
      <button className="btn" onClick={leave}>
        Simpan dan kembali ke kasir
      </button>
    </section>
  );
}
