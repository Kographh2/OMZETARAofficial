"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  QrCode,
  UserRound,
  Utensils,
  Gift,
  Settings,
  ArrowLeft,
} from "lucide-react";
import QRCode from "qrcode";
import { Camera } from "./qr-camera";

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
  "rounded-xl bg-blue-700 text-white font-semibold px-4 py-3 disabled:opacity-40";
export function CustomerPoints({
  slug,
  name,
  enabled,
  onPage,
}: {
  slug: string;
  name: string;
  enabled?: boolean;
  onPage: (active: boolean) => void;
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
  const activate = useCallback(
    (mode: string) => {
      scanning(false);
      image("");
      show(mode);
      onPage(Boolean(mode));
      window.scrollTo(0, 0);
    },
    [onPage],
  );
  const navigate = useCallback(
    (mode: string) => {
      const url = new URL(location.href);
      if (mode) url.searchParams.set("halaman", mode.toLowerCase());
      else url.searchParams.delete("halaman");
      if (url.hash.includes("claim=")) url.hash = "";
      if (url.href !== location.href) history.pushState(null, "", url);
      activate(mode);
    },
    [activate],
  );
  const run = useCallback(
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
          navigate("");
          return;
        }
        set(v);
        remember(Boolean(v.member));
        if (v.pass)
          image(await QRCode.toDataURL(v.pass, { width: 236, margin: 4 }));
        if (v.credited != null) {
          save("");
          say("Berhasil menambahkan " + v.credited + " poin.");
          const url = new URL(location.href);
          url.hash = "";
          url.searchParams.set("halaman", "qr");
          history.replaceState(null, "", url);
        }
      } catch {
        say("Koneksi terputus. Buka ulang profil untuk memeriksa saldo.");
      } finally {
        working.current = false;
        wait(false);
      }
    },
    [slug, navigate],
  );
  function open(mode: string) {
    navigate(mode);
    if (mode) void run("read");
  }
  useEffect(() => {
    install(
      matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    );
    function restore() {
      const key = new URLSearchParams(location.hash.slice(1)).get("claim");
      const tab = new URLSearchParams(location.search).get("halaman");
      const mode = key
        ? "QR"
        : tab === "qr"
          ? "QR"
          : tab === "profil"
            ? "Profil"
            : tab === "pengaturan"
              ? "Pengaturan"
              : "";
      if (key) save(key);
      activate(mode);
      if (enabled || mode) void run("read");
    }
    restore();
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, [enabled, activate, run]);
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
    navigate("QR");
    void run("pass", id ? { reward: id } : {});
  }
  const close = () => navigate("");
  return (
    <>
      {!page && enabled && !known && (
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
          className="grid justify-items-center gap-1 aria-[current=page]:text-blue-700"
          aria-current={!page ? "page" : undefined}
          onClick={close}
        >
          <Utensils size={19} />
          Menu
        </button>
        <button
          aria-current={page === "QR" ? "page" : undefined}
          aria-label="QR klaim poin"
          onClick={() => open("QR")}
          className="-mt-5 grid h-[72px] w-[72px] place-items-center rounded-full border-4 border-white bg-blue-700 text-white shadow"
        >
          <QrCode size={34} />
        </button>
        <button
          className="grid justify-items-center gap-1 aria-[current=page]:text-blue-700"
          aria-current={
            page === "Profil" || page === "Pengaturan" ? "page" : undefined
          }
          onClick={() => open("Profil")}
        >
          <UserRound size={19} />
          Profil
        </button>
      </nav>
      {page && (
        <section
          className="mx-auto w-full max-w-lg space-y-5 py-5 text-sm"
          aria-label={page}
        >
          <header className="flex items-center gap-3">
            <button
              aria-label="Kembali"
              onClick={() => open(page === "Pengaturan" ? "Profil" : "")}
              className="rounded-full border bg-white p-3"
            >
              <ArrowLeft size={19} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-slate-500">{name}</p>
              <h2 className="text-xl font-bold">
                {page === "QR" ? "QR & klaim poin" : page}
              </h2>
            </div>
            {page !== "Pengaturan" && (
              <button
                onClick={() => open("Pengaturan")}
                aria-label="Pengaturan"
                className="rounded-full border bg-white p-3"
              >
                <Settings size={19} />
              </button>
            )}
          </header>
          {page === "Pengaturan" && (
            <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-white p-5">
              <dt>Toko</dt>
              <dd className="break-words font-semibold">{name}</dd>
              <dt>Perangkat</dt>
              <dd>{installed ? "Aplikasi layar utama" : "Browser"}</dd>
              <dt>Identitas poin</dt>
              <dd>
                {data?.linked
                  ? "Akun terhubung"
                  : data?.member
                    ? "Tersimpan di perangkat"
                    : "Tamu"}
              </dd>
              <dt>Kamera</dt>
              <dd>Digunakan saat memindai struk</dd>
            </dl>
          )}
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
              {page !== "Pengaturan" && (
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
              )}
              {!installed && page !== "QR" && (
                <details
                  open={!data.member}
                  className="rounded-xl bg-stone-50 p-3"
                >
                  <summary className="font-semibold">
                    Tambahkan ke layar utama
                  </summary>
                  <p className="mt-2">
                    Android · Chrome → ⋮ → Tambahkan ke layar utama. iPhone ·
                    Safari → Bagikan → Tambahkan ke Layar Utama. Buka dari ikon
                    itu dan aktifkan poin sebelum memesan. Masuk dengan akun
                    yang sama jika penyimpanan terpisah.
                  </p>
                </details>
              )}
              {page !== "Pengaturan" &&
                (!data.member ? (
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
                          <div className="grid gap-3 rounded-xl border bg-white p-4">
                            <h3 className="text-base font-bold">
                              Sudah punya struk?
                            </h3>
                            <p>
                              Pindai QR di struk atau masukkan kode untuk
                              menambahkan poin.
                            </p>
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
                                    !["/order/" + slug, "/order/" + slug + "/survei"].includes(url.pathname) ||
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
                              <summary className="cursor-pointer text-center font-semibold text-blue-700">
                                Masukkan kode struk
                              </summary>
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
                        {page === "Profil" && (
                          <>
                            <h3 className="text-base font-bold">
                              Tukar di kasir
                            </h3>
                            {!data.rewards.length && <p>Belum ada hadiah.</p>}
                            {data.rewards.map((r) => (
                              <div
                                key={r.id}
                                className="rounded-xl border border-line bg-white p-4"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <b>{r.title}</b>
                                  <button
                                    disabled={data.balance < r.cost}
                                    className="text-slate-800 disabled:text-muted"
                                    onClick={() =>
                                      pass(
                                        "Tukar " +
                                          r.cost +
                                          " poin · " +
                                          r.title,
                                        r.id,
                                      )
                                    }
                                  >
                                    {data.balance >= r.cost
                                      ? "Tukar " + r.cost
                                      : "Kurang " +
                                        (r.cost - data.balance)}{" "}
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
                            <h3 className="text-base font-bold">
                              Riwayat terbaru
                            </h3>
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
                  </>
                ))}
              {page === "Pengaturan" &&
                (!data.linked ? (
                  <details open>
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
                ))}
            </>
          )}
        </section>
      )}
    </>
  );
}
