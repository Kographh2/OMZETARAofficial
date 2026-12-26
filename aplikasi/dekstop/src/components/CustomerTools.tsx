import { ScreenScan } from "./ScreenScan";
import { useCallback, useRef, useState } from "react";
import {
  PointTools,
  type PointCall,
  type PointResult,
} from "../../../../src/components/point-tools";
import { useSettlement } from "../../../../src/components/holiday-notice";
import { apiRequest } from "../lib/api/client";
type Auth = { token: string; tenantId: string };
type Match = {
  number: string;
  id: string;
  name: string;
  total: number;
  paid: boolean;
  items: { name: string; qty: number; total: number }[];
  status: string;
};
const next: Record<string, string> = {
  pending: "Terima pesanan",
  accepted: "Mulai siapkan",
  preparing: "Tandai siap",
  ready: "Selesaikan pesanan",
};
export function usePoints(token: string, tenantId: string) {
  return useCallback<PointCall>(
    (body) =>
      apiRequest<PointResult>("/v1/points", {
        method: "POST",
        token,
        tenantId,
        body,
      }),
    [token, tenantId],
  );
}
function counter(
  auth: Auth,
  num: string,
  op: string,
  expected?: string,
  phone = false,
) {
  return apiRequest<Match>("/v1/counter", {
    method: "POST",
    ...auth,
    body: { num, op, expected, phone },
  });
}
export function Advance({
  auth,
  num,
  id,
  initial,
}: {
  auth: Auth;
  num: string;
  id: string;
  initial: string;
}) {
  const [status, set] = useState(initial),
    [busy, wait] = useState(false),
    [error, say] = useState("");
  return (
    <div className="no-print">
      {next[status] ? (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            wait(true);
            say("");
            try {
              set((await counter(auth, num, "advance:" + status, id)).status);
            } catch {
              say("Periksa kembali status pesanan di riwayat.");
            } finally {
              wait(false);
            }
          }}
        >
          {next[status]}
        </button>
      ) : (
        "Pesanan selesai"
      )}{" "}
      {error}
    </div>
  );
}
export function CustomerTools({
  mid,
  token,
  tenantId,
  pay,
  empty,
}: Auth & {
  mid?: string;
  empty: boolean;
  pay: (id: string) => Promise<void>;
}) {
  const paused = useSettlement()?.paused;
  const call = usePoints(token, tenantId);
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, set] = useState(""),
    [busy, wait] = useState(false),
    [num, type] = useState(""),
    [order, show] = useState<Match>(),
    [error, say] = useState("");
  function open(mode: string) {
    set(mode);
    show(undefined);
    type("");
    say("");
    ref.current?.showModal();
  }
  const auth = { token, tenantId };
  return (
    <>
      {paused && (
        <button
          className="btn btn-secondary monitor-toggle"
          onClick={() => open("counter")}
        >
          QRIS di kasir
        </button>
      )}
      <button
        className="btn btn-secondary monitor-toggle"
        onClick={() => open("points")}
      >
        Tukar poin
      </button>
      <dialog ref={ref} className="pair-dialog" onClose={() => set("")}>
        <button
          className="btn btn-secondary"
          onClick={() => ref.current?.close()}
        >
          Tutup
        </button>
        {mode === "points" ? (
          <PointTools
            call={call}
            scanner={(read) => (
              <ScreenScan auth={{ ...auth, mid }} kind="reward" read={read} />
            )}
          />
        ) : paused ? (
          <form
            style={{
              display: "grid",
              gap: 12,
              textAlign: "left",
              marginTop: 16,
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              wait(true);
              say("");
              try {
                if (!order) show(await counter(auth, num, "lookup"));
                else if (empty) {
                  const match = await counter(
                    auth,
                    order.number,
                    "match",
                    order.id,
                    new FormData(e.currentTarget).has("phone"),
                  );
                  await pay(match.id);
                  ref.current?.close();
                }
              } catch (e) {
                say(
                  e instanceof Error
                    ? e.message
                    : "Periksa nomor pesanan dan cabang.",
                );
              } finally {
                wait(false);
              }
            }}
          >
            {!order && (
              <ScreenScan
                auth={{ ...auth, mid }}
                kind="order"
                read={(value) => {
                  const n = value.slice(10);
                  type(n);
                  wait(true);
                  void counter(auth, n, "lookup")
                    .then(show)
                    .catch(() => say("Periksa nomor dan cabang."))
                    .finally(() => wait(false));
                }}
              />
            )}
            <strong>Pesanan online · QRIS di kasir</strong>
            <input
              className="input"
              aria-label="Nomor pesanan"
              required
              placeholder="Nomor pesanan pelanggan"
              disabled={busy}
              value={num}
              onChange={(e) => {
                type(e.target.value.toUpperCase());
                show(undefined);
                say("");
              }}
            />
            {!order ? (
              <button className="btn btn-primary" disabled={busy}>
                Periksa pesanan
              </button>
            ) : (
              <>
                <b>
                  {order.number} · {order.name}
                </b>
                {order.items.map((item, i) => (
                  <div key={i}>
                    {item.qty} × {item.name} · Rp
                    {item.total.toLocaleString("id-ID")}
                  </div>
                ))}
                <strong>Total Rp{order.total.toLocaleString("id-ID")}</strong>
                {!order.paid && (
                  <label>
                    <input type="checkbox" name="phone" /> Tampilkan juga QRIS
                    di HP pelanggan
                  </label>
                )}
                {order.paid ? (
                  <>
                    <b>Lunas</b>
                    <Advance
                      auth={auth}
                      num={order.number}
                      id={order.id}
                      initial={order.status}
                    />
                  </>
                ) : !empty ? (
                  <p>Selesaikan keranjang kasir dahulu.</p>
                ) : (
                  <>
                    <label>
                      <input type="checkbox" required /> Saya sudah mencocokkan
                      nomor, nama, item dan total dengan pelanggan.
                    </label>
                    <button className="btn btn-primary" disabled={busy}>
                      Tampilkan QRIS
                    </button>
                  </>
                )}
              </>
            )}
            <p role="alert">{error}</p>
          </form>
        ) : (
          <p>Periode QRIS di kasir berakhir.</p>
        )}
      </dialog>
    </>
  );
}
