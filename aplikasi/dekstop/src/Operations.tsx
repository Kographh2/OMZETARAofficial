import { useCallback, useEffect, useRef, useState } from "react";
import type { CashierMe } from "./types/api";
import { apiRequest, installation } from "./lib/api/client";
import "./operations.css";

type Shift = {
  id: string;
  opened_at: string;
  closed_at: string | null;
  opening: number;
  cash: number;
  split: number;
  expected: number;
  counted: number | null;
  note: string | null;
};
const steps = {
  pending: ["Baru", "Terima"],
  accepted: ["Diterima", "Mulai masak"],
  preparing: ["Disiapkan", "Tandai siap"],
  ready: ["Siap", "Sudah diserahkan"],
};
type Ticket = {
  id: string;
  number: string;
  name: string | null;
  notes: string | null;
  time: string;
  type: "dine_in" | "takeaway" | "pickup";
  status: keyof typeof steps;
  items: {
    qty: number;
    name: string;
    notes: string | null;
    options: { value: string }[];
  }[];
};
type Snapshot = {
  shift: Shift | null;
  history: Shift[];
  pending: number;
  tickets: Ticket[];
};
const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
const date = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WIB";
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Operasi gagal.";

export function Operations({
  cashier,
  token,
  unsynced,
}: {
  unsynced: number;
  cashier: CashierMe;
  token: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const branch = cashier.branch;
  const mismatch =
    installation &&
    (installation.branch_id !== branch?.id ||
      installation.tenant_id !== cashier.tenant.id);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        Shift &amp; Dapur
      </button>
      <dialog
        className="oz-dialog"
        aria-label="Shift dan dapur"
        ref={dialog}
        onClose={() => {
          setOpen(false);
        }}
      >
        <button
          type="button"
          className="oz-dismiss"
          onClick={() => dialog.current?.close()}
        >
          Tutup tampilan ×
        </button>
        {open &&
          (!branch || !cashier.user || mismatch ? (
            <p role="alert">Periksa akun dan cabang perangkat.</p>
          ) : !token ? (
            <p role="alert">Sesi tidak tersedia. Silakan masuk kembali.</p>
          ) : (
            <Panel
              unsynced={unsynced}
              key={[cashier.tenant.id, branch.id, cashier.user.id].join("/")}
              token={token}
              tenantId={cashier.tenant.id}
              branchId={branch.id}
              name={branch.name}
            />
          ))}
      </dialog>
    </>
  );
}
function Panel({
  token,
  tenantId,
  branchId,
  name,
  unsynced,
}: {
  unsynced: number;
  token: string;
  tenantId: string;
  branchId: string;
  name: string;
}) {
  const [data, setData] = useState<Snapshot>();
  const [kitchen, setKitchen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const serial = useRef(0);
  const saving = useRef(false);
  const request = useCallback(
    <T,>(body?: unknown) =>
      apiRequest<T>("/v1/operations", {
        token,
        tenantId,
        branchId,
        method: body ? "POST" : "GET",
        body,
        timeoutMs: 9000,
      }),
    [token, tenantId, branchId],
  );
  const refresh = useCallback(async () => {
    if (saving.current) return;
    const version = ++serial.current;
    try {
      const snapshot = await request<Snapshot>();
      if (version === serial.current) {
        setData(snapshot);
        setOffline("");
      }
    } catch (e) {
      if (version === serial.current) {
        setData(undefined);
        setOffline(message(e));
      }
    }
  }, [request]);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => {
      window.clearInterval(timer);
      serial.current++;
    };
  }, [refresh]);
  async function save(body: unknown, success: string) {
    if (saving.current) return;
    saving.current = true;
    serial.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(body);
      setNotice(success);
    } catch (e) {
      setError(message(e));
    } finally {
      saving.current = false;
      await refresh();
      setBusy(false);
    }
  }
  return (
    <section className="oz-ops" aria-label="Operasional cabang">
      <header>
        <strong>{name}</strong>
        <button aria-pressed={!kitchen} onClick={() => setKitchen(false)}>
          Shift &amp; kas
        </button>
        <button aria-pressed={kitchen} onClick={() => setKitchen(true)}>
          Dapur {data?.tickets.length}
        </button>
        <button disabled={busy} onClick={() => void refresh()}>
          Muat ulang
        </button>
      </header>
      {offline && <p role="alert">{offline} Mencoba lagi otomatis.</p>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{busy ? "Menyimpan…" : notice}</p>
      {!data && !offline && <p>Memuat operasional…</p>}
      {data && (
        <div hidden={kitchen}>
          {unsynced > 0 && (
            <p role="alert">
              {unsynced} transaksi tunai lokal belum terkonfirmasi. Periksa menu
              Parkir dan sinkronkan sebelum menghitung kas. Transaksi masuk ke
              shift saat dikonfirmasi server.
            </p>
          )}
          <Drawer
            key={data.shift?.id ?? "new"}
            data={data}
            busy={busy}
            save={save}
          />
          <h3>10 shift terakhir saya</h3>
          {!data.history.length && <p>Belum ada shift yang ditutup.</p>}
          {data.history.map((h) => (
            <details key={h.id}>
              <summary>
                {date(h.closed_at!)} · Kas akhir {rupiah(h.counted!)} · Selisih{" "}
                {rupiah(h.counted! - h.expected)}
              </summary>
              <Balances shift={h} />
              {h.note && <p>{h.note}</p>}
            </details>
          ))}
        </div>
      )}
      {data && kitchen && (
        <>
          <p>Pesanan lunas · Terlama lebih dulu · Diperbarui setiap 10 detik</p>
          {!data.tickets.length && <p>Belum ada pesanan untuk dapur.</p>}
          <div className="oz-tickets">
            {data.tickets.map((t) => (
              <article key={t.id} data-stage={t.status}>
                <header>
                  <strong>{t.number}</strong>
                  <b>{steps[t.status][0]}</b>
                </header>
                <small>
                  {date(t.time)} ·{" "}
                  {
                    {
                      dine_in: "Makan di sini",
                      takeaway: "Bungkus",
                      pickup: "Ambil sendiri",
                    }[t.type]
                  }
                </small>
                {t.name && <strong>{t.name}</strong>}
                {t.notes && <aside>Catatan pesanan · {t.notes}</aside>}
                <ul>
                  {t.items.map((item, i) => (
                    <li key={i}>
                      <b>
                        {item.qty} × {item.name}
                      </b>
                      {item.options.length > 0 && (
                        <div>{item.options.map((o) => o.value).join(", ")}</div>
                      )}
                      {item.notes && <aside>{item.notes}</aside>}
                    </li>
                  ))}
                </ul>
                <button
                  className="oz-act"
                  disabled={busy}
                  onClick={() =>
                    void save(
                      {
                        action: "advance",
                        id: t.id,
                        status: t.status,
                      },
                      "Pesanan " + t.number + " diperbarui.",
                    )
                  }
                >
                  {steps[t.status][1]}
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Balances({ shift: s }: { shift: Shift }) {
  return (
    <>
      <p>Dibuka {date(s.opened_at)}</p>
      <dl>
        <dt>Modal awal</dt>
        <dd>{rupiah(s.opening)}</dd>
        <dt>Penjualan tunai</dt>
        <dd>{rupiah(s.cash)}</dd>
        <dt>Tunai dari QRIS gabungan</dt>
        <dd>{rupiah(s.split)}</dd>
        <dt>Seharusnya di laci</dt>
        <dd>
          <strong>{rupiah(s.expected)}</strong>
        </dd>
      </dl>
    </>
  );
}

function Drawer({
  data,
  busy,
  save,
}: {
  data: Snapshot;
  busy: boolean;
  save: (body: unknown, success: string) => Promise<void>;
}) {
  const s = data.shift;
  const [input, setInput] = useState("");
  const [note, setNote] = useState("");
  const [openingId] = useState(() => crypto.randomUUID());
  const amount = Number(input);
  const valid = /^\d+$/.test(input) && Number.isSafeInteger(amount);
  const diff = amount - (s?.expected ?? 0);
  const blocked = !!s && (data.pending > 0 || (diff !== 0 && !note.trim()));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || blocked || busy) return;
        if (s)
          void save(
            { action: "close", id: s.id, amount, expected: s.expected, note },
            "Shift ditutup.",
          );
        else
          void save({ action: "open", id: openingId, amount }, "Shift dibuka.");
      }}
    >
      <h2>{s ? "Shift aktif" : "Buka shift"}</h2>
      {s ? (
        <Balances shift={s} />
      ) : (
        <p>
          Buka sebelum bertransaksi. Kas dihitung per operator di cabang ini.
        </p>
      )}
      {data.pending > 0 && (
        <p role="alert">
          {data.pending} pembayaran gabungan belum selesai. Shift belum bisa
          ditutup.
        </p>
      )}
      <label>
        {s ? "Uang fisik di laci" : "Modal awal"} (Rp)
        <input
          required
          inputMode="numeric"
          pattern="[0-9]+"
          maxLength={16}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      {input && !valid && <p role="alert">Masukkan rupiah bulat yang valid.</p>}
      {s && (
        <>
          {valid && (
            <p>
              Selisih <strong>{rupiah(diff)}</strong>
            </p>
          )}
          <label>
            Catatan {valid && diff !== 0 && "(alasan selisih wajib)"}
            <textarea
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </>
      )}
      <button className="oz-act" disabled={busy || blocked || !valid}>
        {s ? "Tutup dan simpan shift" : "Buka shift"}
      </button>
    </form>
  );
}
