"use client";
import { useEffect, useState, useRef } from "react";
import { QrCode, UserRound, Utensils, Gift, X } from "lucide-react";
import QRCode from "qrcode";
import { Camera } from "./qr-camera";
import { OrderLayer } from "../app/order/[slug]/order-layer";
type Profile = {
  enabled: boolean;
  member: boolean;
  linked: boolean;
  balance: number;
  rate: number;
  rewards: { id: string; title: string; cost: number }[];
  history: { label: string; delta: number; at: string }[];
  credited?: number;
  pass?: string;
  expires?: string;
};
const primary =
  "rounded-xl bg-slate-800 text-white font-semibold px-4 py-3 disabled:opacity-40";
export function CustomerPoints({
  slug,
  name,
  enabled,
}: {
  slug: string;
  name: string;
  enabled?: boolean;
}) {
  const [page, show] = useState(""),
    [data, set] = useState<Profile>(),
    [claim, save] = useState(""),
    [message, say] = useState(""),
    [qr, image] = useState(""),
    [purpose, title] = useState(""),
    [busy, wait] = useState(false),
    [installed, install] = useState(false),
    [known, remember] = useState(false);
  const [scan, scanning] = useState(false);
  const working = useRef(false);
  async function run(op: string, extra: Record<string, string> = {}) {
    if (working.current) return;
    working.current = true;
    wait(true);
    say("");
    image("");
    try {
      const r = await fetch("/api/points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, op, ...extra }),
      });
      const v = await r.json();
      if (!r.ok || v.notice) {
        say(v.error || v.notice);
        return;
      }
      if (op === "logout") {
        set(undefined);
        remember(false);
        show("");
        return;
      }
      set(v);
      remember(Boolean(v.member));
      if (v.pass)
        image(await QRCode.toDataURL(v.pass, { width: 236, margin: 4 }));
      if (v.credited != null) {
        save("");
        say("Berhasil menambahkan " + v.credited + " poin.");
        history.replaceState(null, "", location.pathname + location.search);
      }
    } catch {
      say("Koneksi terputus. Buka ulang profil untuk memeriksa saldo.");
    } finally {
      working.current = false;
      wait(false);
    }
  }
  function open(mode: string) {
    scanning(false);
    show(mode);
    void run("read");
  }
  useEffect(() => {
    install(
      matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    );
    const handle = () => {
      const key = new URLSearchParams(location.hash.slice(1)).get("claim");
      if (key) {
        save(key);
        open("Profil");
      }
    };
    handle();
    if (enabled && !location.hash.includes("claim=")) void run("read");
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, [slug, enabled]);
  useEffect(() => {
    if (!qr || !data?.expires) return;
    const id = setTimeout(
      () => {
        image("");
        say("QR kedaluwarsa. Buat QR baru.");
      },
      Math.max(0, Date.parse(data.expires) - Date.now()),
    );
    return () => clearTimeout(id);
  }, [qr, data?.expires]);
  function pass(label: string, id?: string) {
    title(label);
    show("QR");
    void run("pass", id ? { reward: id } : {});
  }
  const close = () => show("");
  return (
    <>
      {enabled && !known && (
        <button
          onClick={() => open("Profil")}
          className="mb-4 flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs text-slate-950"
        >
          <Gift size={22} />
          <span>
            <b className="block text-sm">Kumpulkan poin dari pesanan ini</b>
            Aktifkan sebelum memesan.
            {!installed && " Tambahkan ke layar utama agar mudah kembali."}
          </span>
        </button>
      )}
      <nav
        aria-label="Menu pelanggan"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
        className="fixed left-1/2 z-30 flex h-16 w-[min(92vw,340px)] -translate-x-1/2 items-center justify-around rounded-full border border-line bg-white text-xs font-semibold shadow-lg"
      >
        <button
          className="grid justify-items-center gap-1"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <Utensils size={19} />
          Menu
        </button>
        <button
          aria-label="QR klaim poin"
          onClick={() => open("QR")}
          className="-mt-5 grid h-[72px] w-[72px] place-items-center rounded-full border-4 border-white bg-slate-800 text-white shadow"
        >
          <QrCode size={34} />
        </button>
        <button
          className="grid justify-items-center gap-1"
          onClick={() => open("Profil")}
        >
          <UserRound size={19} />
          Profil
        </button>
      </nav>
      {page && (
        <OrderLayer label={page} onClose={close}>
          <button
            aria-label="Kembali"
            className="absolute inset-0 bg-black/40"
            onClick={close}
          />
          <section className="relative max-h-[94%] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-2xl bg-white p-5 text-sm">
            <header className="flex items-center justify-between">
              <b className="text-lg">{page} pelanggan</b>
              <button onClick={close} aria-label="Tutup">
                <X />
              </button>
            </header>
            {message && (
              <p role="status" className="rounded-xl bg-amber-50 p-3">
                {message}
              </p>
            )}
            {busy ? (
              <p>Memuat…</p>
            ) : !data ? (
              <button onClick={() => run("read")}>Coba lagi</button>
            ) : !data.enabled ? (
              <p>Program poin {name} sedang tidak aktif.</p>
            ) : (
              <>
                <div className="rounded-2xl bg-slate-950 p-5 text-white">
                  <div className="flex justify-between gap-2">
                    <b>{name}</b>
                    <Gift />
                  </div>
                  <p className="my-4 text-3xl font-semibold tabular-nums">
                    {data.balance.toLocaleString("id-ID")} poin
                  </p>
                  <p className="text-xs">
                    {data.linked
                      ? "Akun terhubung"
                      : data.member
                        ? "Anggota perangkat"
                        : "Tamu"}{" "}
                    · 1 poin tiap Rp{data.rate.toLocaleString("id-ID")} per
                    transaksi lunas
                  </p>
                </div>
                {!installed && (
                  <details
                    open={!data.member}
                    className="rounded-xl bg-stone-50 p-3"
                  >
                    <summary className="font-semibold">
                      Tambahkan ke layar utama
                    </summary>
                    <p className="mt-2">
                      Android · Chrome → ⋮ → Tambahkan ke layar utama. iPhone ·
                      Safari → Bagikan → Tambahkan ke Layar Utama. Buka dari
                      ikon itu dan aktifkan poin sebelum memesan. Masuk dengan
                      akun yang sama jika penyimpanan terpisah.
                    </p>
                  </details>
                )}
                {!data.member ? (
                  <>
                    <p>
                      Izinkan toko menyimpan ID acak di browser ini selama 365
                      hari? Poin otomatis masuk setelah pesanan online lunas.
                      Menghapus data browser bisa menghilangkan akses tamu.
                      Hubungkan akun untuk memulihkannya.
                    </p>
                    <button className={primary} onClick={() => run("enroll")}>
                      Izinkan dan aktifkan poin
                    </button>{" "}
                    <button onClick={close}>Nanti</button>
                  </>
                ) : (
                  <>
                    {claim && (
                      <button
                        className={primary}
                        onClick={() => run("claim", { claim })}
                      >
                        Klaim poin struk ini
                      </button>
                    )}
                    {qr ? (
                      <div className="text-center">
                        <b>{purpose}</b>
                        <img
                          className="mx-auto"
                          src={qr}
                          alt="QR anggota untuk kasir"
                        />
                        <strong className="tracking-widest">{data.pass}</strong>
                        <p>Tunjukkan ke kasir · Sekali pakai, 5 menit.</p>
                        <button
                          className="mt-3 underline"
                          onClick={() => open("Profil")}
                        >
                          Periksa saldo
                        </button>
                      </div>
                    ) : (
                      <>
                        {page === "QR" && (
                          <div className="grid gap-3">
                            <button
                              className="rounded-xl border border-slate-300 p-3 font-semibold"
                              onClick={() => scanning(!scan)}
                            >
                              {scan ? "Tutup kamera" : "Pindai QR struk"}
                            </button>
                            {scan && (
                              <Camera
                                read={async (raw) => {
                                  let url: URL;
                                  try {
                                    url = new URL(raw);
                                  } catch {
                                    return false;
                                  }
                                  const key = new URLSearchParams(
                                    url.hash.slice(1),
                                  ).get("claim");
                                  if (
                                    (url.protocol !== "https:" &&
                                      url.origin !== location.origin) ||
                                    url.pathname !== "/order/" + slug ||
                                    !key ||
                                    !/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(
                                      key,
                                    )
                                  )
                                    return false;
                                  scanning(false);
                                  await run("claim", { claim: key });
                                  return true;
                                }}
                              />
                            )}
                            <details>
                              <summary>Masukkan kode struk</summary>
                              <form
                                className="mt-2 grid gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void run("claim", {
                                    claim: String(
                                      new FormData(e.currentTarget).get("key"),
                                    ).trim(),
                                  });
                                }}
                              >
                                <input
                                  className="rounded border p-2"
                                  name="key"
                                  placeholder="Kode klaim struk"
                                  required
                                />
                                <button className={primary}>Klaim</button>
                              </form>
                            </details>
                          </div>
                        )}
                        <button
                          className={primary}
                          onClick={() => pass("Klaim poin pembelian langsung")}
                        >
                          Tunjukkan QR anggota ke kasir
                        </button>
                        <h3 className="font-semibold">Tukar di kasir</h3>
                        {!data.rewards.length && <p>Belum ada hadiah.</p>}
                        {data.rewards.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-line p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <b>{r.title}</b>
                              <button
                                disabled={data.balance < r.cost}
                                className="text-slate-800 disabled:text-muted"
                                onClick={() =>
                                  pass(
                                    "Tukar " + r.cost + " poin · " + r.title,
                                    r.id,
                                  )
                                }
                              >
                                {data.balance >= r.cost
                                  ? "Tukar " + r.cost
                                  : "Kurang " + (r.cost - data.balance)}{" "}
                                poin
                              </button>
                            </div>
                            <progress
                              className="mt-2 h-1 w-full accent-slate-700"
                              max={r.cost}
                              value={Math.max(0, data.balance)}
                            />
                          </div>
                        ))}
                        <h3 className="font-semibold">Riwayat terbaru</h3>
                        {!data.history.length && (
                          <p>Belum ada transaksi poin.</p>
                        )}
                        {data.history.map((h, i) => (
                          <div
                            key={i}
                            className="flex justify-between border-b pb-2"
                          >
                            <span>
                              {h.label}
                              <small className="block text-muted">
                                {new Date(h.at).toLocaleString("id-ID", {
                                  timeZone: "Asia/Jakarta",
                                })}{" "}
                                WIB
                              </small>
                            </span>
                            <b>
                              {h.delta > 0 ? "+" : ""}
                              {h.delta}
                            </b>
                          </div>
                        ))}
                      </>
                    )}
                  </>
                )}
                {!data.linked ? (
                  <details>
                    <summary className="font-semibold">
                      Masuk atau daftar untuk menyimpan poin
                    </summary>
                    <form
                      className="mt-3 grid gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        void run(
                          (
                            (e.nativeEvent as SubmitEvent)
                              .submitter as HTMLButtonElement
                          )?.value || "login",
                          {
                            email: String(f.get("email")),
                            password: String(f.get("password")),
                          },
                        );
                      }}
                    >
                      <input
                        className="rounded-xl border p-3"
                        type="email"
                        required
                        name="email"
                        placeholder="Email"
                      />
                      <input
                        className="rounded-xl border p-3"
                        type="password"
                        required
                        name="password"
                        minLength={8}
                        placeholder="Sandi minimal 8 karakter"
                      />
                      <label>
                        <input type="checkbox" required /> Gabungkan poin
                        perangkat ke akun ini dan simpan ID selama 30 hari.
                        Penggabungan permanen.
                      </label>
                      <button className={primary} value="login">
                        Masuk
                      </button>
                      <button value="register">Daftar</button>
                    </form>
                  </details>
                ) : (
                  <button onClick={() => run("logout")}>
                    Keluar dari perangkat
                  </button>
                )}
              </>
            )}
          </section>
        </OrderLayer>
      )}
    </>
  );
}
