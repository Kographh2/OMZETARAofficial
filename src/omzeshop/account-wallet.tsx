"use client";
import { useEffect, useState, useRef } from "react";
import { PayLogo, PayTicket } from "@/components/pay-ticket";
import { accountTopup, accountTicket } from "./pay";
import { date, rupiah, type Data } from "./model";
type Run = (p: Record<string, unknown>, message?: string) => Promise<boolean>;
const labels: Record<string, string> = {
  queued: "Menunggu verifikasi",
  approved: "Sedang diproses",
  sent: "Ditransfer",
  rejected: "Ditolak",
  expired: "Kedaluwarsa",
  creating: "Menyiapkan tagihan",
  issued: "Menunggu pembayaran",
  review: "Perlu pemeriksaan",
  paid: "Saldo masuk",
  reversed: "Dibatalkan penyedia",
};
function Ticket({ id }: { id: string }) {
  const [ticket, set] = useState<
      | (NonNullable<Awaited<ReturnType<typeof accountTicket>>> & {
          image?: string;
        })
      | null
    >(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      const t = await accountTicket(id);
      const image =
        t?.channel === "QRIS"
          ? await import("qrcode").then((q) =>
              q.toDataURL(t.code, { width: 480, margin: 4 }),
            )
          : undefined;
      if (active) set(t ? { ...t, image } : null);
    }
    load().catch(() => {
      if (active) set(null);
    });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  if (ticket === undefined) return <p role="status">Memuat tagihan…</p>;
  if (!ticket)
    return (
      <button
        onClick={() => {
          set(undefined);
          retry(attempt + 1);
        }}
      >
        Tagihan belum tersedia · Coba lagi
      </button>
    );
  return <PayTicket {...ticket} live />;
}
export function AccountWallet({
  d,
  run,
  notify,
}: {
  d: Data;
  run: Run;
  notify: (s: string) => void;
}) {
  const w = d.wallet;
  const [mode, choose] = useState(""),
    [amount, change] = useState(50000),
    [channel, pick] = useState("QRIS"),
    [busy, wait] = useState(false);
  const key = useRef("");
  const history = w?.history ?? [],
    pending = history.find((x) => ["issued", "creating"].includes(x.status));
  const paused = history.some((x) => ["review", "reversed"].includes(x.status));
  if (!w)
    return (
      <p>Saldo OMZEPAY belum tersedia. Muat ulang setelah layanan aktif.</p>
    );
  const withdraw = mode === "bank";
  const available = channel === "QRIS" ? w.qris : w.retail;
  const valid =
    Number.isInteger(amount) && amount >= 10000 && amount <= 1000000;
  return (
    <>
      <div className="os-wallet">
        <small>OMZEPAY · Saldo akun</small>
        <h2>{rupiah(w.available)}</h2>
        <p>Dana ditahan {rupiah(w.held)}</p>
      </div>
      <div className="os-row">
        <button
          className="os-primary"
          disabled={busy || paused || !!pending || (!w.qris && !w.retail)}
          onClick={() => {
            pick(w.qris ? "QRIS" : "ALFAMART");
            choose(mode === "add" ? "" : "add");
          }}
        >
          Isi saldo
        </button>
        <button
          disabled={busy || !w.withdraw || !!w.held || w.available < 10000}
          onClick={() => {
            change(Math.min(w.available, 1000000));
            choose(withdraw ? "" : "bank");
          }}
        >
          Tarik saldo
        </button>
      </div>
      <small>
        Saldo pribadi terpisah dari kredit toko. Pembayaran lintas toko belum
        tersedia.
      </small>
      {paused && (
        <p role="alert">
          Ada transaksi dalam pemeriksaan. Hubungi Admin OMZETARA.
        </p>
      )}
      {!w.qris && !w.retail && (
        <p>Isi saldo belum aktif atau sedang dalam pemeliharaan.</p>
      )}
      {!w.withdraw && <small>Penarikan bank belum tersedia.</small>}
      {mode && !paused && (withdraw ? !!w.withdraw && !w.held : !pending) && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid || busy) return;
            const bank = String(
              new FormData(e.currentTarget).get("bank") || "",
            ).trim();
            wait(true);
            try {
              key.current ||= crypto.randomUUID();
              if (withdraw) {
                if (
                  await run(
                    { op: "accountWithdraw", amount, bank, key: key.current },
                    "Penarikan diajukan. Dana ditahan untuk verifikasi.",
                  )
                ) {
                  key.current = "";
                  choose("");
                }
              } else {
                const result = await accountTopup({
                  amount,
                  channel,
                  key: key.current,
                });
                if (result.error) {
                  notify(result.error);
                  return;
                }
                window.history.replaceState(
                  window.history.state,
                  "",
                  location.pathname + "#omzepay",
                );
                location.reload();
              }
            } catch {
              notify("Koneksi terputus. Cek riwayat sebelum mencoba kembali.");
            } finally {
              wait(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <legend>
              {withdraw ? "Penarikan ke rekening pribadi" : "Isi saldo akun"}
            </legend>
            {!withdraw && (
              <div className="os-row">
                {["QRIS", "ALFAMART", "INDOMARET"].map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-pressed={c === channel}
                    disabled={!(c === "QRIS" ? w.qris : w.retail)}
                    onClick={() => {
                      key.current = "";
                      pick(c);
                    }}
                  >
                    <PayLogo code={c} />
                  </button>
                ))}
              </div>
            )}
            <label>
              Nominal (Rp10.000 – Rp1.000.000)
              <input
                type="number"
                value={amount || ""}
                min={10000}
                max={withdraw ? Math.min(w.available, 1000000) : 1000000}
                required
                onChange={(e) => {
                  key.current = "";
                  change(Number(e.target.value));
                }}
              />
            </label>
            {withdraw ? (
              <>
                <label>
                  Nama bank dan 4 digit terakhir rekening
                  <input
                    required
                    name="bank"
                    placeholder="BCA 1234"
                    maxLength={41}
                    pattern="[A-Za-z .\-]{2,36} [0-9]{4}"
                    onChange={() => {
                      key.current = "";
                    }}
                  />
                </label>
                <p>
                  Admin akan mencocokkan identitas dan rekening atas nama Anda
                  sebelum transfer manual. Jangan kirim PIN atau OTP.
                </p>
              </>
            ) : (
              <p>
                Saldo bertambah setelah pembayaran terverifikasi. Biaya kanal
                tidak ditambahkan ke saldo.
              </p>
            )}
            <button
              className="os-primary"
              disabled={
                !valid || (withdraw ? amount > w.available : !available)
              }
            >
              {busy
                ? "Memproses…"
                : withdraw
                  ? "Ajukan penarikan"
                  : "Buat tagihan"}{" "}
              · {rupiah(amount)}
            </button>
          </fieldset>
        </form>
      )}
      {pending?.status === "issued" && (
        <Ticket id={pending.id} key={pending.id} />
      )}
      <details open>
        <summary>Mutasi akun</summary>
        {!history.length && <p>Belum ada transaksi akun.</p>}
        {history.map((x) => (
          <div key={x.id} className="os-row spread">
            <span>
              {x.bank || x.channel} · {labels[x.status]}
              <br />
              <small>{date(x.created)}</small>
            </span>
            <strong>{rupiah(x.amount)}</strong>
          </div>
        ))}
      </details>
    </>
  );
}
export function WalletQueue({ d, run }: { d: Data; run: Run }) {
  if (!d.wallet) return <p>Layanan saldo belum terhubung.</p>;
  const config = d.wallet.config;
  return (
    <>
      {config && (
        <form
          className="os-panel"
          key={config.revision}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              topup = f.has("topup"),
              payout = f.has("payout");
            const enabling =
              (topup && !config.deposits) || (payout && !config.withdrawals);
            if (
              enabling &&
              !confirm(
                "Persetujuan penyedia dan tinjauan hukum untuk layanan ini sudah lengkap, serta proses verifikasi rekening siap?",
              )
            )
              return;
            void run(
              {
                op: "walletSettings",
                expected: config.revision,
                topup,
                payout,
                confirmed: enabling,
              },
              "Pengaturan OMZEPAY disimpan.",
            );
          }}
        >
          <h2>OMZEPAY · Saldo pribadi</h2>
          <label className="os-row">
            <input
              type="checkbox"
              name="topup"
              defaultChecked={config.deposits}
            />
            Isi saldo melalui BinderPay OMZETARA
          </label>
          <p>
            QRIS, Alfamart dan Indomaret mengikuti status pemeliharaan
            masing-masing. Aktifkan hanya setelah persetujuan penggunaan kanal
            untuk isi saldo.
          </p>
          <label className="os-row">
            <input
              type="checkbox"
              name="payout"
              defaultChecked={config.withdrawals}
            />
            Penarikan manual ke rekening pribadi
          </label>
          <button className="os-primary">Simpan pengaturan saldo</button>
        </form>
      )}
      <h2>Penarikan akun dan pemeriksaan</h2>
      <p>
        Verifikasi identitas dan rekening di luar aplikasi. Transfer manual
        hanya setelah persetujuan berhasil. Jangan ulangi transfer jika status
        belum berubah.
      </p>
      {!d.wallet.queue?.length && <p>Antrean kosong.</p>}
      {d.wallet.queue?.map((x) => (
        <section className="os-panel" key={x.id}>
          <strong>
            {x.name} · {rupiah(x.amount)} · {labels[x.status]}
          </strong>
          <span>
            {x.email} · {x.bank || x.channel}
          </span>
          <small>
            {date(x.created)} · {x.id}
          </small>
          {x.status === "queued" && (
            <div className="os-row">
              <button
                onClick={() => {
                  if (confirm("Identitas dan rekening sudah diverifikasi?"))
                    void run({
                      op: "accountProcess",
                      id: x.id,
                      step: "approve",
                    });
                }}
              >
                Setujui
              </button>
              <button
                onClick={() => {
                  if (confirm("Tolak permintaan dan lepaskan dana?"))
                    void run({
                      op: "accountProcess",
                      id: x.id,
                      step: "reject",
                    });
                }}
              >
                Tolak
              </button>
            </div>
          )}
          {x.status === "approved" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const ref = new FormData(e.currentTarget).get("ref");
                if (
                  confirm(
                    "Transfer telah berhasil dan bukti bank telah dicocokkan?",
                  )
                )
                  void run({
                    op: "accountProcess",
                    id: x.id,
                    step: "sent",
                    ref,
                  });
              }}
            >
              <label>
                Referensi transfer bank
                <input name="ref" required minLength={6} maxLength={80} />
              </label>
              <button>Catat transfer selesai</button>
            </form>
          )}
        </section>
      ))}
    </>
  );
}
