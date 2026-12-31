"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  ShoppingCart,
  Store as ShopIcon,
  House,
  UserRound,
  Heart,
  Search,
  Minus,
  Plus,
  ChevronRight,
  Truck,
  Share2,
  Package,
  MapPin,
  Settings,
  Wallet,
  RefreshCw,
  ReceiptText,
  Navigation,
  X,
} from "lucide-react";
import { authAction, changeShop, refreshShop } from "./actions";
import {
  sections,
  categories,
  rupiah,
  price,
  quote,
  date,
  short,
  payoutStatus,
  orderStatus,
  balance,
  type Data,
  type Order,
  type Product,
  type Carrier,
  type Store,
} from "./model";
import { CourierMap } from "./map";
import "./market.css";
import {
  RateItem,
  RatingLabel,
  ProductInfo,
  HomeBalance,
} from "./product-info";
import { PayLogo } from "@/components/pay-ticket";
import { WalletQueue } from "./account-wallet";
import { PayCode, Credits } from "./checkout";
type Run = (
  p: Record<string, unknown>,
  message?: string,
  file?: File,
) => Promise<boolean>;
const emptyState: Data = {
  orders: [],
  products: [],
  ledger: [],
  payouts: [],
  accounts: [],
  stores: [],
  me: null,
  mine: null,
  rules: {
    promo: 0,
    cap: 0,
    budget: 0,
    jne: 12000,
    jnt: 11000,
    local_rate: 8000,
  },
};
function Logo() {
  return (
    <span className="os-logo">
      <Photo src="/brand/omzetara-mark.svg" alt="" />
      <span>
        OMZESHOP <small>v1.0</small>
      </span>
    </span>
  );
}
function Photo({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" />;
}
function CarrierLogo({ name }: { name: Carrier }) {
  return name === "Lokal" ? (
    <span className="os-row">
      <Truck size={18} /> Lokal
    </span>
  ) : (
    <Photo
      src={name === "JNE" ? "/brand/jne.svg" : "/brand/jnt.png"}
      alt={name}
    />
  );
}
function field(
  title: string,
  key: string,
  value: string | number = "",
  type = "text",
  optional = false,
) {
  return (
    <label>
      {title}
      <input
        name={key}
        defaultValue={value}
        type={type}
        required={!optional}
        min={type === "number" ? 0 : undefined}
        maxLength={350}
      />
    </label>
  );
}
function collect(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  const result: Record<string, string | number> = {};
  for (const [key, val] of fd.entries())
    if (typeof val === "string")
      result[key] = e.currentTarget.querySelector(
        'input[type=number][name="' + key + '"]',
      )
        ? Number(val)
        : val.trim();
  return result;
}
function Login({
  base,
  after,
  notify,
}: {
  base: string;
  after: () => void;
  notify: (s: string) => void;
}) {
  const [signup, register] = useState(false),
    [next, go] = useState("akun");
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("google"))
      notify(
        "Google belum terhubung atau proses dibatalkan. Coba kembali atau gunakan email.",
      );
    if (params.get("next") === "keranjang") go("keranjang");
  }, [notify]);
  const [busy, wait] = useState(false),
    [recover, reset] = useState(false),
    [message, tell] = useState("");
  return (
    <section className="os-panel os-narrow os-login">
      <Logo />
      <div className="os-choice">
        {["Masuk", "Daftar"].map((v, i) => (
          <button
            type="button"
            key={v}
            disabled={busy}
            aria-pressed={!recover && signup === !!i}
            onClick={() => {
              reset(false);
              register(!!i);
              tell("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <h1>
        {recover
          ? "Buat kata sandi"
          : signup
            ? "Buat akun belanja"
            : "Selamat datang"}
      </h1>
      <p>
        {recover
          ? "Untuk akun lama atau kata sandi yang terlupa, gunakan email akun Anda."
          : signup
            ? "Sudah punya akun OMZETARA? Pilih Masuk dan gunakan akun tersebut."
            : "Gunakan akun OMZETARA atau OMZESHOP yang sudah terdaftar."}
      </p>
      {!recover && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            try {
              const response = await fetch(base + "/auth/google?next=" + next, {
                method: "POST",
              });
              if (!response.ok) throw Error();
              const { url } = await response.json();
              if (new URL(url).protocol !== "https:") throw Error();
              location.assign(url);
            } catch {
              notify("Google belum tersedia. Coba lagi atau gunakan email.");
              wait(false);
            }
          }}
        >
          <button disabled={busy} className="os-google">
            <Photo src="/brand/google-g.png" alt="" />
            Lanjutkan dengan Google
          </button>
          <small className="os-or">atau dengan email</small>
        </form>
      )}
      <form
        key={recover ? "recover" : signup ? "new" : "login"}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          wait(true);
          tell("");
          try {
            const result = await authAction(
              String(f.get("email")),
              String(f.get("password") || ""),
              recover ? "recover" : signup ? "register" : "login",
              String(f.get("confirm") || ""),
            );
            if (result.error || result.message)
              tell(result.error || result.message || "");
            else after();
          } catch {
            tell("Tidak bisa menghubungi layanan akun. Silakan coba lagi.");
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
          />
        </label>
        {!recover && (
          <label>
            Kata sandi
            <input
              name="password"
              required
              type="password"
              minLength={signup ? 8 : 1}
              maxLength={signup ? 72 : 256}
              autoComplete={signup ? "new-password" : "current-password"}
            />
          </label>
        )}
        {!recover && signup && (
          <label>
            Ulangi kata sandi
            <input
              name="confirm"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
            />
          </label>
        )}
        {message && <p role="status">{message}</p>}
        <button className="os-primary" disabled={busy}>
          {busy
            ? "Memproses…"
            : recover
              ? "Kirim tautan"
              : signup
                ? "Daftar dengan email"
                : "Masuk dengan email"}
        </button>
        {!signup && !recover && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              reset(true);
              tell("");
            }}
          >
            Lupa atau belum punya kata sandi?
          </button>
        )}
      </form>
    </section>
  );
}
function ChangePassword() {
  const [open, show] = useState(false),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    show(new URLSearchParams(location.search).has("password"));
  }, []);
  return (
    <details
      className="os-panel"
      open={open}
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>Buat atau ubah kata sandi</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          wait(true);
          try {
            const r = await authAction(
              "",
              String(f.get("password")),
              "password",
              String(f.get("confirm")),
            );
            tell(r.error || r.message || "");
            if (!r.error) form.reset();
          } catch {
            tell("Periksa koneksi dan coba lagi.");
          } finally {
            wait(false);
          }
        }}
      >
        <p>Kata sandi ini juga digunakan untuk akun OMZETARA Anda.</p>
        <label>
          Kata sandi baru
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
          />
        </label>
        <label>
          Ulangi kata sandi
          <input
            type="password"
            name="confirm"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
          />
        </label>
        <button disabled={busy}>Simpan kata sandi</button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  );
}
function Rider({ o, notify }: { o: Order; notify: (s: string) => void }) {
  const [on, start] = useState(false);
  useEffect(() => {
    if (!on) return;
    if (!navigator.geolocation) {
      notify("GPS tidak didukung.");
      start(false);
      return;
    }
    let last = 0,
      live = true;
    const stop = () => {
      if (live) {
        start(false);
        notify("Lokasi belum dapat dikirim. Periksa izin GPS dan koneksi.");
      }
    };
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        if (!live || Date.now() - last < 5000) return;
        last = Date.now();
        void changeShop({
          op: "gps",
          id: o.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        })
          .then((r) => {
            if (r.error) stop();
          })
          .catch(stop);
      },
      stop,
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 30000 },
    );
    return () => {
      live = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [on, o.id, notify]);
  return (
    <div>
      <p>
        Lokasi dibagikan kepada pembeli dan toko selama halaman aktif. Hentikan
        setelah tiba.
      </p>
      <button className="os-primary" onClick={() => start(!on)}>
        <Navigation size={16} />
        {on ? "Berhenti berbagi" : "Bagikan lokasi"}
      </button>
    </div>
  );
}
function Delivery({
  o,
  run,
  role,
  d,
  notify,
}: {
  o: Order;
  run: Run;
  role: "owner" | "buyer" | "admin" | "rider";
  d: Data;
  notify: (s: string) => void;
}) {
  const buyer = role === "buyer",
    owner = role === "owner",
    staff = role === "admin",
    local = o.carrier === "Lokal";
  const action = (op: string) => void run({ op, id: o.id });
  return (
    <article className="os-panel">
      <div className="os-row spread">
        <strong>
          {d.stores.find((s) => s.id === o.tenant_id)?.name} · #{short(o.id)}
        </strong>
        <b className="os-state">{orderStatus[o.state]}</b>
      </div>
      <small>{date(o.created_at)}</small>
      {o.items.map((l) => (
        <div key={l.id}>
          <div className="os-line">
            <Photo src={l.image} alt="" />
            <div>
              {l.name}
              <small>
                {l.qty} × {rupiah(l.price)}
              </small>
            </div>
            <strong>{rupiah(l.price * l.qty)}</strong>
          </div>
          {buyer && o.state === "completed" && o.buyer === d.me?.id && (
            <RateItem
              d={d}
              invoice={o.id}
              item={l.id}
              name={l.name}
              run={run}
            />
          )}
        </div>
      ))}
      <div className="os-row spread">
        <CarrierLogo name={o.carrier} />
        <small>
          {o.grams} g · Ongkir {rupiah(o.shipping)}
        </small>
      </div>
      {o.recipient && (
        <p>
          {o.recipient.name} · {o.recipient.phone}
          <br />
          {o.recipient.address}, {o.recipient.city} {o.recipient.postcode}
        </p>
      )}
      <small>
        Produk {rupiah(o.goods)} · Subsidi {rupiah(o.subsidy)} · Layanan{" "}
        {rupiah(o.fee)}
      </small>
      <strong>
        {owner ? "Hak toko " + rupiah(o.goods) : "Total " + rupiah(o.total)}
      </strong>
      {o.state === "pending" && (
        <small>
          Bayar dalam 30 menit. Setelah tagihan terbit, ikuti waktu berlaku pada
          kode.
        </small>
      )}
      {o.state === "pending" && buyer && (
        <PayCode
          method={o.method}
          store={o.tenant_id}
          amount={o.total}
          sale={o.id}
          notify={notify}
        />
      )}
      {o.state === "pending" && !o.qr_locked && (buyer || owner) && (
        <button
          onClick={() => {
            if (confirm("Batalkan pesanan dan kembalikan stok?"))
              action("cancel");
          }}
        >
          Batalkan pesanan
        </button>
      )}
      {o.state === "packing" && owner && (
        <form
          onSubmit={(e) => void run({ ...collect(e), op: "ship", id: o.id })}
        >
          {!local && field("Nomor resi", "tracking")}
          <button className="os-primary">
            {local ? "Minta kurir lokal" : "Simpan resi dan kirim"}
          </button>
        </form>
      )}
      {o.tracking && (
        <a
          target="_blank"
          rel="noreferrer"
          href={
            o.carrier === "JNE"
              ? "https://www.jne.co.id/"
              : "https://jet.co.id/"
          }
        >
          Lacak resi {o.tracking} di {o.carrier} ↗
        </a>
      )}
      {o.state === "transit" && (
        <>
          {local && staff && (
            <form
              onSubmit={(e) =>
                void run({ ...collect(e), op: "assign", id: o.id })
              }
            >
              <label>
                Kurir lokal
                <select name="courier" defaultValue={o.courier || ""} required>
                  <option value="">Pilih kurir</option>
                  {d.accounts
                    .filter((u) => u.courier && !u.blocked && u.id !== o.buyer)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} · {u.email}
                      </option>
                    ))}
                </select>
              </label>
              <button>Tugaskan kurir</button>
            </form>
          )}
          {role === "rider" && <Rider o={o} notify={notify} />}
          {local &&
            !staff &&
            (o.located && o.lat != null && o.lng != null ? (
              <>
                <CourierMap lat={o.lat} lng={o.lng} />
                <small>
                  Lokasi terakhir · {date(o.located)}{" "}
                  {Date.now() - Date.parse(o.located) > 60000
                    ? "· Belum diperbarui"
                    : ""}
                </small>
              </>
            ) : (
              <p>
                {o.courier
                  ? "Menunggu lokasi dari kurir."
                  : "Menunggu penugasan kurir."}
              </p>
            ))}
          {buyer && (
            <button
              className="os-primary"
              onClick={() => {
                if (
                  confirm(
                    "Konfirmasi barang sudah diterima dan sesuai pesanan?",
                  )
                )
                  action("finish");
              }}
            >
              Pesanan sudah diterima
            </button>
          )}
        </>
      )}
    </article>
  );
}
function Payouts({ d, staff, run }: { d: Data; staff: boolean; run: Run }) {
  return (
    <>
      <p>
        Antrean diproses berurutan mulai H+1 hari kerja WIB. Sabtu dan Minggu
        libur. Waktu selesai bergantung pada antrean.
      </p>
      {!d.payouts.length && <p>Belum ada penarikan.</p>}
      {d.payouts.map((w) => (
        <article key={w.id} className="os-panel">
          <div className="os-row spread">
            <strong>
              #{w.queue} · {d.stores.find((s) => s.id === w.tenant_id)?.name}
            </strong>
            <b>{payoutStatus[w.state]}</b>
          </div>
          <h3>{rupiah(w.amount)}</h3>
          <p>
            {w.destination} · Mulai {w.due}
          </p>
          {w.ref && <small>Referensi transfer · {w.ref}</small>}
          {staff && ["approved", "queued"].includes(w.state) && (
            <>
              {w.state === "queued" ? (
                <button
                  className="os-primary"
                  onClick={() => void run({ op: "payapprove", id: w.id })}
                >
                  Setujui penarikan
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    const f = collect(e);
                    if (
                      confirm(
                        "Sudah mengirim dana untuk antrean #" +
                          w.queue +
                          " sebesar " +
                          rupiah(w.amount) +
                          "?",
                      )
                    )
                      void run({ ...f, op: "sent", id: w.id });
                  }}
                >
                  {field("Referensi bank unik", "ref")}
                  <button className="os-primary">Catat transfer bank</button>
                </form>
              )}
              <button
                onClick={() => {
                  if (confirm("Tolak dan kembalikan saldo?"))
                    void run({ op: "reject", id: w.id });
                }}
              >
                Tolak permintaan
              </button>
            </>
          )}
        </article>
      ))}
    </>
  );
}
function BackHandle() {
  const [leaving, set] = useState(false),
    x = useRef(0);
  function go() {
    if (leaving) return;
    set(true);
    setTimeout(() => location.assign("/super-admin"), 270);
  }
  return (
    <button
      aria-label="Kembali ke OMZETARA"
      title="Tarik ke kanan untuk kembali ke OMZETARA"
      className={"os-pull" + (leaving ? " leaving" : "")}
      onClick={go}
      onPointerDown={(e) => {
        x.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.style.width =
            Math.max(32, Math.min(138, 32 + e.clientX - x.current)) + "px";
      }}
      onPointerUp={(e) => {
        if (e.clientX - x.current > 50) go();
        e.currentTarget.style.width = "";
      }}
    >
      <ChevronRight size={18} />
    </button>
  );
}
function ShopRoute({ d, s, run }: { d: Data; s: Store; run: Run }) {
  const info = d.links?.[s.id],
    methods = d.wallets?.find((x) => x.store === s.id);
  if (!info) return <p>Pengaturan pembayaran belum tersedia.</p>;
  if (!info.bound) {
    if (!info.choices?.length)
      return (
        <p>
          Belum ada merchant OMZETARA aktif dengan akun pemilik yang sama.{" "}
          <a href="/super-admin/merchant">Periksa merchant</a>
        </p>
      );
    return (
      <div className="os-panel">
        <strong>Pilih merchant milik akun ini</strong>
        {info.choices.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              if (
                confirm(
                  "Hubungkan pembayaran " + s.name + " ke " + c.name + "?",
                )
              )
                void run(
                  { op: "bind", id: s.id, merchant: c.id },
                  "Merchant terhubung.",
                );
            }}
          >
            {c.name} · {c.main ? "Utama" : "Langsung"}
          </button>
        ))}
      </div>
    );
  }
  if (!info.active)
    return (
      <p>
        Pembayaran ditahan. Periksa status pemilik, merchant dan transaksi
        bermasalah.
      </p>
    );
  return (
    <div className="os-panel">
      <strong>BinderPay · {info.choices?.[0]?.name}</strong>
      <span>
        {[methods?.qris && "QRIS", methods?.retail && "Alfamart & Indomaret"]
          .filter(Boolean)
          .join(" · ") || "Belum ada kanal aktif"}
      </span>
      {(!methods?.retail || !methods?.qris) && (
        <small>
          Periksa izin di <a href="/super-admin/merchant">Merchant</a> dan
          metode web di akun toko. Gerai mengikuti izin VA web dan status
          pemeliharaan ritel.
        </small>
      )}
      {!info.bank && (
        <small>Lengkapi rekening di OMZETARA sebelum mencairkan subsidi.</small>
      )}
    </div>
  );
}
function Console({
  d,
  run,
  notify,
}: {
  d: Data;
  run: Run;
  notify: (s: string) => void;
}) {
  const [tab, select] = useState(0),
    [q, search] = useState("");
  const r = d.rules;
  const completed = d.orders.filter((o) => o.state === "completed");
  const sum = (key: "fee" | "subsidy" | "goods") =>
    completed.reduce((n, o) => n + o[key], 0);
  return (
    <>
      <BackHandle />
      <div className="os-row spread">
        <h1>Operasional</h1>
        <a
          href="https://store.omzetara.biz.id"
          target="_blank"
          rel="noreferrer"
        >
          Buka etalase ↗
        </a>
      </div>
      <div className="os-tabs">
        {[
          "Toko",
          "Pengguna",
          "Pesanan",
          "Penarikan toko",
          "Promo & ongkir",
          "OMZEPAY",
        ].map((name, i) => (
          <button
            key={i}
            aria-current={i === tab ? "page" : undefined}
            onClick={() => select(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="os-stats">
        {[
          ["Produk terjual", sum("goods")],
          ["Biaya platform", sum("fee")],
          ["Subsidi dibayar", sum("subsidy")],
          ["Saldo toko", balance(d.ledger)],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{rupiah(Number(v))}</strong>
          </div>
        ))}
      </div>
      {tab === 5 && <WalletQueue d={d} run={run} />}
      {tab === 0 && d.reviewPolicy && (
        <section className="os-panel">
          <label className="os-row">
            <input
              type="checkbox"
              checked={d.reviewPolicy.enabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                if (
                  enabled ||
                  confirm(
                    "Alihkan semua pengajuan tertunda ke pemeriksaan manual?",
                  )
                )
                  void run({
                    op: "reviewPolicy",
                    enabled,
                    revision: d.reviewPolicy?.revision,
                  });
              }}
            />
            Persetujuan otomatis untuk pelanggan berbayar
          </label>
          <small>
            Hanya untuk pemilik sekaligus admin aktif dengan pembayaran dan
            identitas terverifikasi. Pengajuan yang belum memenuhi syarat dalam
            5 menit diperiksa manual. Toko yang dinonaktifkan tetap ditahan.
          </small>
        </section>
      )}
      {tab <= 1 && (
        <input
          type="search"
          aria-label="Cari akun atau toko"
          placeholder="Cari nama, email, atau toko"
          value={q}
          onChange={(e) => search(e.target.value.toLowerCase())}
        />
      )}
      {tab === 0 &&
        d.reviews?.map((r) => (
          <div className="os-panel" key={r.ref}>
            <strong>Perlu rekonsiliasi · {r.status}</strong>
            <small>
              {r.ref} · {rupiah(r.amount)}
            </small>
          </div>
        ))}
      {tab === 0 &&
        d.stores
          .filter((s) => (s.name + s.slug).toLowerCase().includes(q))
          .map((s) => (
            <div className="os-panel" key={s.id}>
              <div className="os-row spread">
                <strong>
                  {s.name} · {s.city}
                </strong>
                <small>/{s.slug}</small>
              </div>
              <p>{s.description}</p>
              <p>{d.accounts.find((u) => u.id === s.owner_id)?.email}</p>
              {d.decisions?.[s.id] && (
                <p>
                  {
                    {
                      pending: "Pemeriksaan otomatis",
                      manual: "Perlu pemeriksaan manual",
                      held: "Ditahan admin",
                      automatic: "Disetujui otomatis",
                      approved: "Disetujui admin",
                    }[d.decisions[s.id]]
                  }
                </p>
              )}
              {!s.approved && d.decisions?.[s.id] === "pending" && (
                <button
                  onClick={() =>
                    void run(
                      { op: "holdReview", id: s.id },
                      "Pengajuan ditahan untuk tinjauan manual.",
                    )
                  }
                >
                  Tahan pengajuan
                </button>
              )}
              {s.approved && <ShopRoute d={d} s={s} run={run} />}
              <strong>
                Subsidi tersedia{" "}
                {rupiah(balance(d.ledger.filter((l) => l.tenant_id === s.id)))}
              </strong>
              <button
                onClick={() =>
                  void run({ op: "approve", id: s.id, enabled: !s.approved })
                }
              >
                {s.approved ? "Nonaktifkan toko" : "Setujui toko"}
              </button>
            </div>
          ))}
      {tab === 1 &&
        d.accounts
          .filter((u) => (u.email + u.name).toLowerCase().includes(q))
          .map((u) => (
            <div className="os-panel" key={u.id}>
              <strong>{u.name}</strong>
              <p>{u.email}</p>
              <div className="os-row">
                <button
                  onClick={() => {
                    if (confirm("Ubah akses akun " + u.email + "?"))
                      void run({ op: "block", id: u.id, enabled: !u.blocked });
                  }}
                >
                  {u.blocked ? "Buka blokir" : "Blokir akun"}
                </button>
                <button
                  onClick={() =>
                    void run({ op: "rider", id: u.id, enabled: !u.courier })
                  }
                >
                  {u.courier ? "Cabut akses kurir" : "Jadikan kurir"}
                </button>
              </div>
            </div>
          ))}
      {tab === 2 &&
        d.orders.map((o) => (
          <Delivery
            key={o.id}
            o={o}
            run={run}
            role="admin"
            d={d}
            notify={notify}
          />
        ))}
      {tab < 3 && ![d.stores, d.accounts, d.orders][tab].length && (
        <p>Belum ada data.</p>
      )}
      {tab === 3 && <Payouts d={d} staff run={run} />}
      {tab === 4 && (
        <form
          className="os-panel"
          key={JSON.stringify(r)}
          onSubmit={(e) =>
            void run({ ...collect(e), op: "rules", before: r.budget })
          }
        >
          <h2>Anggaran promo</h2>
          <p>
            Diskon platform dicadangkan saat checkout dan dikembalikan jika
            batal. Diskon toko mengurangi harga jual.
          </p>
          {field("Promo platform (%)", "promo", r.promo, "number")}
          {field("Maksimum per pesanan (Rp)", "cap", r.cap, "number")}
          {field("Sisa anggaran (Rp)", "budget", r.budget, "number")}
          <h2>Estimasi per kg</h2>
          <p>
            Estimasi tarif per kg. Setiap bagian kilogram dibulatkan ke atas per
            toko.
          </p>
          {field("JNE (Rp)", "jne", r.jne, "number")}
          {field("J&T (Rp)", "jnt", r.jnt, "number")}
          {field("Lokal satu kota (Rp)", "local_rate", r.local_rate, "number")}
          <button className="os-primary">Simpan pengaturan</button>
        </form>
      )}
    </>
  );
}
function Seller({
  d,
  run,
  notify,
  link,
}: {
  d: Data;
  run: Run;
  notify: (s: string) => void;
  link: (s: string) => string;
}) {
  const s = d.stores.find((t) => t.id === d.mine);
  const [edit, set] = useState<Product | null | undefined>(),
    [tab, select] = useState(0);
  const own = d.products.filter((p) => p.tenant_id === d.mine);
  if (s && !s.approved)
    return (
      <section className="os-panel os-narrow" role="status">
        <ShopIcon size={32} />
        <small>{s.name}</small>
        <h1>Sedang menunggu verifikasi</h1>
        <p>
          Pengajuan toko sedang diperiksa. Halaman ini akan diperbarui otomatis.
          Anda tetap bisa berbelanja selama menunggu.
        </p>
        <a href={link("akun")}>
          Kembali ke akun <ArrowRight size={18} />
        </a>
      </section>
    );
  return (
    <>
      <div className="os-row spread">
        <h1>{s?.name || "Buka toko"}</h1>
        {s && (
          <a href={link("saldo")}>
            <Wallet size={17} /> Saldo
          </a>
        )}
      </div>
      {!s && (
        <p>
          Setelah diajukan, toko akan ditinjau Admin OMZETARA. Etalase baru
          terlihat setelah disetujui.
        </p>
      )}
      {s && (
        <>
          <p>
            {s.approved
              ? "Etalase aktif"
              : "Menunggu persetujuan Admin OMZETARA"}{" "}
            · /{s.slug}
          </p>
          <div className="os-tabs">
            {["Produk", "Pesanan masuk", "Profil toko"].map((l, i) => (
              <button
                key={l}
                onClick={() => select(i)}
                aria-current={tab === i ? "page" : undefined}
              >
                {l}
              </button>
            ))}
          </div>
        </>
      )}
      {(!s || tab === 2) && (
        <form
          className="os-panel"
          onSubmit={(e) =>
            void run(
              { ...collect(e), op: "store", ...(s ? { slug: s.slug } : {}) },
              "Menunggu persetujuan toko.",
            )
          }
        >
          {field("Nama toko", "name", s?.name)}
          {!s && (
            <label>
              Alamat tetap · store.omzetara.biz.id/
              <input
                name="slug"
                required
                pattern="[a-z0-9][a-z0-9\-]{2,48}"
                placeholder="nama-toko"
              />
            </label>
          )}
          {field("Kota asal", "city", s?.city || d.me?.city)}
          <label>
            Cerita toko
            <textarea
              name="description"
              maxLength={1000}
              defaultValue={s?.description}
            />
          </label>
          <small>
            Perubahan profil perlu persetujuan ulang sebelum produk tayang.
          </small>
          <button className="os-primary">Ajukan toko</button>
        </form>
      )}
      {s && tab === 0 && (
        <>
          {edit === undefined ? (
            <>
              <div className="os-row spread">
                <button className="os-primary" onClick={() => set(null)}>
                  <Plus size={18} />
                  Tambah produk
                </button>
                {s.approved && <a href={link(s.slug)}>Lihat toko ↗</a>}
              </div>
              {!own.length && (
                <p>Tambahkan foto, berat dan stok produk pertama.</p>
              )}
              {own.map((p) => (
                <button className="os-line" key={p.id} onClick={() => set(p)}>
                  <Photo src={p.image} alt="" />
                  <div>
                    {p.name}
                    <small>
                      {rupiah(price(p))} · {p.stock} tersedia ·{" "}
                      {p.visible ? "Tayang" : "Disembunyikan"}
                    </small>
                  </div>
                  Ubah
                </button>
              ))}
            </>
          ) : (
            <form
              className="os-panel"
              onSubmit={async (e) => {
                const el = e.currentTarget,
                  form = collect(e);
                const file = new FormData(el).get("photo") as File;
                if (
                  await run(
                    {
                      ...form,
                      op: "product",
                      id: edit?.id,
                      before: edit?.stock || 0,
                      visible: !!form.visible,
                      image: edit?.image || "",
                    },
                    "Produk tersimpan.",
                    file,
                  )
                )
                  set(undefined);
              }}
            >
              <div className="os-row spread">
                <h2>{edit ? "Ubah produk" : "Produk baru"}</h2>
                <button type="button" onClick={() => set(undefined)}>
                  Tutup
                </button>
              </div>
              {field("Nama produk", "name", edit?.name)}
              <label>
                Foto produk · hingga 3 MB
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  name="photo"
                  required={!edit}
                />
              </label>
              <label>
                Kategori
                <select name="category" defaultValue={edit?.category}>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Deskripsi
                <textarea
                  name="description"
                  defaultValue={edit?.description}
                  maxLength={1000}
                />
              </label>
              <div className="os-pair">
                {field("Harga (Rp)", "price", edit?.price, "number")}
                {field(
                  "Potongan toko (%)",
                  "discount",
                  edit?.discount ?? 0,
                  "number",
                )}
                {field("Berat (gram)", "grams", edit?.grams, "number")}
                {field("Stok", "stock", edit?.stock, "number")}
              </div>
              <label className="os-row">
                <input
                  type="checkbox"
                  name="visible"
                  defaultChecked={edit?.visible ?? true}
                />
                Tampilkan produk
              </label>
              <button className="os-primary">Simpan produk</button>
            </form>
          )}
        </>
      )}
      {s &&
        tab === 1 &&
        (d.orders.some((o) => o.tenant_id === s.id) ? (
          d.orders
            .filter((o) => o.tenant_id === s.id)
            .map((o) => (
              <Delivery
                d={d}
                key={o.id}
                o={o}
                run={run}
                role="owner"
                notify={notify}
              />
            ))
        ) : (
          <p>Belum ada pesanan masuk.</p>
        ))}
    </>
  );
}
function WalletView({ d, run }: { d: Data; run: Run }) {
  const key = useRef("");
  return (
    <>
      <h1>Saldo OMZESHOP</h1>
      <div className="os-wallet">
        <small>Subsidi tersedia</small>
        <h2>{rupiah(balance(d.ledger))}</h2>
        <p>
          Pembayaran pelanggan langsung ke merchant. Saldo ini hanya memuat
          subsidi platform setelah dikurangi biaya layanan.
        </p>
      </div>
      <form
        className="os-panel"
        onSubmit={async (e) => {
          const form = collect(e);
          key.current ||= crypto.randomUUID();
          if (
            await run(
              { ...form, op: "withdraw", key: key.current },
              "Masuk antrean pencairan.",
            )
          )
            key.current = "";
        }}
      >
        {field("Nominal (Rp)", "amount", "", "number")}
        <small>Transfer hanya ke rekening terverifikasi oleh admin.</small>
        <button className="os-primary">Ajukan penarikan</button>
      </form>
      <Payouts d={d} staff={false} run={run} />
      <h2>Mutasi</h2>
      {d.ledger.map((l) => (
        <div className="os-row spread" key={l.id}>
          <span>
            {l.kind === "sale"
              ? "Penjualan #" + short(l.sale || "")
              : l.kind === "hold"
                ? "Dana ditahan"
                : "Dana dikembalikan"}
            <small>{date(l.created_at)}</small>
          </span>
          <b>{rupiah(l.amount)}</b>
        </div>
      ))}
    </>
  );
}
type Basket = Record<string, number>;
function CartGroup({
  s,
  items,
  cart,
  update,
  d,
  run,
  link,
}: {
  s: Store;
  items: Product[];
  cart: Basket;
  update: (value: Basket) => void;
  d: Data;
  run: Run;
  link: (s: string) => string;
}) {
  const [carrier, choose] = useState<Carrier>("JNE"),
    [off, omit] = useState<string[]>([]);
  const selected = items
    .filter((p) => !off.includes(p.id))
    .map((product) => ({ product, qty: cart[product.id] }));
  const cost = quote(selected, carrier, d.rules),
    key = useRef("");
  function setQty(id: string, n: number) {
    const next = { ...cart };
    if (n < 1) delete next[id];
    else next[id] = n;
    update(next);
  }
  const issuer = d.wallets?.find((w) => w.store === s.id);
  const [choice, pay] = useState<Order["method"]>("qris");
  const method =
    choice === "omzepay" && issuer?.credit && issuer.balance
      ? choice
      : choice === "qris" && issuer?.qris
        ? choice
        : choice !== "omzepay" && choice !== "qris" && issuer?.retail
          ? choice
          : issuer?.qris
            ? "qris"
            : issuer?.retail
              ? "alfamart"
              : "omzepay";
  const snapshot = JSON.stringify([
    method,
    carrier,
    cost.total,
    selected.map((l) => [l.product.id, l.qty]),
  ]);
  useEffect(() => {
    key.current = "";
  }, [snapshot]);

  const local = s.city.toLowerCase() === d.me?.city.toLowerCase();
  return (
    <section className="os-panel">
      <a href={link(s.slug)}>
        <ShopIcon size={17} />
        {s.name} · {s.city}
      </a>
      {items.map((p) => (
        <div key={p.id} className="os-line cart">
          <input
            type="checkbox"
            aria-label={"Pilih " + p.name}
            checked={!off.includes(p.id)}
            onChange={(e) =>
              omit(
                e.target.checked
                  ? off.filter((id) => id !== p.id)
                  : [...off, p.id],
              )
            }
          />
          <Photo src={p.image} alt="" />
          <div>
            <a href={link("produk/" + p.id)}>{p.name}</a>
            <small>
              {rupiah(price(p))} · {p.grams} g
            </small>
            {cart[p.id] > p.stock && <small>Stok tersisa {p.stock}</small>}
          </div>
          <div className="os-count">
            <button
              aria-label="Kurangi"
              onClick={() => setQty(p.id, cart[p.id] - 1)}
            >
              <Minus size={14} />
            </button>
            {cart[p.id]}
            <button
              aria-label="Tambah"
              disabled={cart[p.id] >= Math.min(99, p.stock)}
              onClick={() => setQty(p.id, cart[p.id] + 1)}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      ))}
      {!!selected.length && (
        <>
          <div className="os-tabs">
            {(["JNE", "J&T", "Lokal"] as const).map((c) => (
              <button
                key={c}
                aria-current={carrier === c ? "page" : undefined}
                disabled={c === "Lokal" && !local}
                onClick={() => choose(c)}
              >
                <CarrierLogo name={c} />
              </button>
            ))}
          </div>
          <small>
            Estimasi tarif per kg. Kurir lokal tersedia dalam kota yang sama.
          </small>
          {d.me?.address && (
            <a href={link("pengaturan")}>
              <MapPin size={16} />
              {d.me.address}, {d.me.city} {d.me.postcode}
            </a>
          )}
          {[
            ["Produk", cost.goods],
            [
              "Ongkir · " +
                cost.grams +
                " g (" +
                Math.ceil(cost.grams / 1000) +
                " kg)",
              cost.shipping,
            ],
            ["Biaya layanan", 50],
            ["Promo platform", -cost.subsidy],
          ].map(([k, v]) => (
            <div key={k} className="os-row spread">
              <span>{k}</span>
              <span>{rupiah(Number(v))}</span>
            </div>
          ))}
          {d.me && issuer && (
            <div className="os-method">
              <h3>Metode pembayaran</h3>
              {(["qris", "alfamart", "indomaret"] as const).map(
                (ch) =>
                  (ch === "qris" ? issuer.qris : issuer.retail) && (
                    <label key={ch}>
                      <input
                        type="radio"
                        name={"channel-" + s.id}
                        checked={method === ch}
                        onChange={() => pay(ch)}
                      />
                      <PayLogo code={ch.toUpperCase()} />
                    </label>
                  ),
              )}
              {issuer.retail && (
                <small>
                  Untuk gerai, tunjukkan kode di Pesanan. Periksa total termasuk
                  biaya kanal sebelum membayar.
                </small>
              )}
              {issuer.credit && issuer.balance > 0 && (
                <label>
                  <input
                    type="radio"
                    name={"channel-" + s.id}
                    checked={method === "omzepay"}
                    onChange={() => pay("omzepay")}
                  />
                  Kredit toko · {rupiah(issuer.balance)}
                </label>
              )}
              {method === "omzepay" && issuer.balance < cost.total && (
                <small>Kredit toko kurang. Pilih metode lain.</small>
              )}
            </div>
          )}
          {!d.me ? (
            <a
              className="os-primary"
              href={link("masuk?next=keranjang")}
              onClick={() => {
                try {
                  const item = new URLSearchParams(location.search).get("beli");
                  if (item)
                    sessionStorage.setItem(
                      "shop:resume",
                      JSON.stringify({ item, until: Date.now() + 600000 }),
                    );
                  else sessionStorage.removeItem("shop:resume");
                } catch {
                  /* Cart remains available. */
                }
              }}
            >
              Masuk untuk checkout
            </a>
          ) : d.mine === s.id ? (
            <p>Gunakan akun pembeli lain untuk toko Anda.</p>
          ) : !issuer ||
            (!issuer.qris &&
              !issuer.retail &&
              !(issuer.credit && issuer.balance)) ? (
            <p>
              Pembayaran toko sedang tidak tersedia. Silakan coba lagi nanti.
            </p>
          ) : !d.me.address ? (
            <a href={link("pengaturan")} className="os-primary">
              Lengkapi alamat
            </a>
          ) : (
            <button
              className="os-primary"
              disabled={
                selected.some((l) => l.qty > l.product.stock) ||
                (method === "omzepay" &&
                  (!issuer.credit || issuer.balance < cost.total))
              }
              onClick={async () => {
                key.current ||= crypto.randomUUID();
                if (
                  await run(
                    {
                      op: "buy",
                      method,
                      key: key.current,
                      id: s.id,
                      carrier,
                      expected: cost.total,
                      items: selected.map((l) => ({
                        id: l.product.id,
                        qty: l.qty,
                      })),
                    },
                    "Pesanan dibuat. Periksa status di Pesanan.",
                  )
                ) {
                  const next = { ...cart };
                  for (const l of selected) delete next[l.product.id];
                  update(next);
                  key.current = "";
                  location.assign(link("pesanan"));
                }
              }}
            >
              Checkout · {rupiah(cost.total)}
            </button>
          )}
        </>
      )}
    </section>
  );
}
function Browse({
  d,
  store,
  link,
  favorites,
  save,
  add,
  only,
  notify,
}: {
  d: Data;
  store?: Store;
  link: (s: string) => string;
  favorites: string[];
  save: (id: string) => void;
  add: (p: Product) => void;
  only: boolean;
  notify: (s: string) => void;
}) {
  const [filter, search] = useState(""),
    [cat, choose] = useState("Semua"),
    [sort, order] = useState(""),
    [ready, inStock] = useState(false),
    [discount, promo] = useState(false),
    [limit, setLimit] = useState("");
  const startX = useRef<number | null>(null);
  const visible = d.products.filter(
    (p) =>
      p.visible &&
      d.stores.some((s) => s.id === p.tenant_id && s.approved) &&
      (!store || p.tenant_id === store.id) &&
      (!only || favorites.includes(p.id)),
  );
  const find = (p: Product) => d.stores.find((s) => s.id === p.tenant_id)!;
  const list = visible.filter(
    (p) =>
      (!ready || p.stock > 0) &&
      (!discount || p.discount > 0) &&
      (!limit || price(p) <= Number(limit)) &&
      (cat === "Semua" || p.category === cat) &&
      (p.name + " " + find(p).name + " " + find(p).city)
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  if (sort)
    list.sort((a, b) => (price(a) - price(b)) * (sort === "up" ? 1 : -1));

  const [pageNo, turn] = useState(0);
  const picks = visible
    .filter((p) => p.stock)
    .sort((a, b) => b.discount - a.discount)
    .slice(0, 5);
  const featured = picks[pageNo % picks.length];
  return (
    <>
      {!only && !store && <HomeBalance d={d} link={link} />}
      <div className="os-search">
        <Search size={20} />
        <input
          aria-label="Pencarian"
          placeholder="Cari produk, toko, atau kota"
          type="search"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {store ? (
        <section className="os-store">
          <small>ETALASE TOKO</small>
          <h1>{store.name}</h1>
          <p>
            {store.city} · {store.description}
          </p>
          <button
            onClick={async () => {
              const url = "https://store.omzetara.biz.id/" + store.slug;
              try {
                if (navigator.share)
                  await navigator.share({ title: store.name, url });
                else {
                  await navigator.clipboard.writeText(url);
                  notify("Tautan disalin.");
                }
              } catch {
                notify(url);
              }
            }}
          >
            <Share2 size={15} />
            Bagikan toko
          </button>
        </section>
      ) : only ? (
        <h1>Tersimpan</h1>
      ) : (
        !filter &&
        featured &&
        cat === "Semua" && (
          <section
            className="os-hero"
            onTouchStart={(e) => {
              startX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (startX.current === null || picks.length < 2) return;
              const delta = startX.current - e.changedTouches[0].clientX;
              if (Math.abs(delta) > 50)
                turn((pageNo + picks.length + Math.sign(delta)) % picks.length);
              startX.current = null;
            }}
          >
            <div>
              <small>
                {find(featured).name} / {featured.category}
              </small>
              <h1>{featured.name}</h1>
              <p>
                {rupiah(price(featured))}
                {featured.discount > 0
                  ? " · Hemat " + featured.discount + "%"
                  : ""}
              </p>
              <a href={link("produk/" + featured.id)}>
                Lihat produk <ArrowRight size={17} />
              </a>
            </div>
            <Photo src={featured.image} alt="" />
            {picks.length > 1 && (
              <div className="os-switch">
                {picks.map((p, i) => (
                  <button
                    key={p.id}
                    aria-label={"Tampilkan " + p.name}
                    aria-pressed={p.id === featured.id}
                    onClick={() => turn(i)}
                  />
                ))}
              </div>
            )}
          </section>
        )
      )}
      <div className="os-tabs">
        {["Semua", ...categories].map((c) => (
          <button
            key={c}
            aria-current={cat === c ? "page" : undefined}
            onClick={() => choose(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="os-row spread">
        <h2>{cat === "Semua" ? "Semua produk" : cat}</h2>
        <select
          aria-label="Urutkan produk"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="">Terbaru</option>
          <option value="up">Termurah</option>
          <option value="down">Termahal</option>
        </select>
      </div>
      <details className="os-refine">
        <summary>
          Filter produk{" "}
          {ready || discount || limit ? "· " + list.length + " hasil" : ""}
        </summary>
        <div className="os-row">
          <label className="os-row">
            <input
              type="checkbox"
              checked={ready}
              onChange={(e) => inStock(e.target.checked)}
            />
            Stok tersedia
          </label>
          <label className="os-row">
            <input
              type="checkbox"
              checked={discount}
              onChange={(e) => promo(e.target.checked)}
            />
            Diskon
          </label>
          <label>
            Harga maksimum (Rp)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Tanpa batas"
              value={limit}
              onChange={(e) =>
                setLimit(e.target.value.replace(/\D/g, "").slice(0, 12))
              }
            />
          </label>
          <button
            onClick={() => {
              inStock(false);
              promo(false);
              setLimit("");
            }}
          >
            Reset filter
          </button>
        </div>
      </details>
      <div className="os-grid">
        {list.map((p) => (
          <article key={p.id} className="os-card">
            <a href={link("produk/" + p.id)}>
              <Photo src={p.image} alt={p.name} />
              <span>{p.name}</span>
              {!!p.discount && <b className="os-off">−{p.discount}%</b>}
            </a>
            <button
              className="os-heart"
              aria-pressed={favorites.includes(p.id)}
              aria-label="Simpan produk"
              onClick={() => save(p.id)}
            >
              <Heart
                size={17}
                fill={favorites.includes(p.id) ? "currentColor" : "none"}
              />
            </button>
            <div>
              {!!p.discount && (
                <small>
                  <s>{rupiah(p.price)}</s>
                </small>
              )}
              <strong>{rupiah(price(p))}</strong>
              <RatingLabel d={d} id={p.id} />
              <a href={link(find(p).slug)}>{find(p).name}</a>
              <small>
                {find(p).city} · Stok {p.stock}
              </small>
            </div>
            <button
              disabled={!p.stock || p.tenant_id === d.mine}
              onClick={() => add(p)}
            >
              <Plus size={15} />
              {!p.stock
                ? "Habis"
                : p.tenant_id === d.mine
                  ? "Milik Anda"
                  : "Keranjang"}
            </button>
          </article>
        ))}
      </div>
      {!list.length && (
        <div className="os-panel">
          <h3>
            {visible.length
              ? "Tidak ada produk yang cocok"
              : only
                ? "Belum ada produk tersimpan"
                : "Belum ada produk terbit"}
          </h3>
          <p>
            {visible.length
              ? "Coba kata kunci atau kategori lain."
              : only
                ? "Ketuk hati pada foto produk untuk menyimpannya."
                : "Belum ada produk yang tersedia."}
          </p>
        </div>
      )}
    </>
  );
}
export function Market({
  initial,
  base,
  path,
  staff = false,
}: {
  initial: Data | null;
  base: string;
  path: string[];
  staff?: boolean;
}) {
  const [d, setData] = useState(initial || emptyState),
    [notice, notify] = useState(""),
    [busy, wait] = useState(false);

  const [cart, setCart] = useState<Basket>({}),
    [saved, setSaved] = useState<string[]>([]);
  const [page = "", pid] = path,
    me = d.me;
  const link = (s = "") => base + "/" + s;
  const [direct, buyOnly] = useState("");
  useEffect(() => {
    if (page !== "keranjang") return;
    let buy = new URLSearchParams(location.search).get("beli");
    try {
      const resume = JSON.parse(
        sessionStorage.getItem("shop:resume") || "null",
      );
      if (
        !buy &&
        resume?.until > Date.now() &&
        typeof resume.item === "string"
      ) {
        buy = resume.item;
        history.replaceState(
          history.state,
          "",
          "?beli=" + encodeURIComponent(resume.item),
        );
      }
      sessionStorage.removeItem("shop:resume");
    } catch {
      /* Use URL selection. */
    }
    buyOnly(buy || "");
  }, [page]);
  const uid = me?.id || "guest",
    cartKey = "shop:bag:" + uid,
    favKey = "shop:hearts:" + uid;
  const lock = useRef(false);
  useEffect(() => {
    if (staff) return;
    try {
      const guest = JSON.parse(localStorage.getItem("shop:bag:guest") || "{}");
      const own = {
        ...guest,
        ...JSON.parse(localStorage.getItem(cartKey) || "{}"),
      };
      const hearts: string[] = Array.from(
        new Set([
          ...JSON.parse(localStorage.getItem("shop:hearts:guest") || "[]"),
          ...JSON.parse(localStorage.getItem(favKey) || "[]"),
        ]),
      );
      setCart(own);
      setSaved(hearts);
      if (me?.id) {
        localStorage.setItem(cartKey, JSON.stringify(own));
        localStorage.setItem(favKey, JSON.stringify(hearts));
        localStorage.removeItem("shop:bag:guest");
        localStorage.removeItem("shop:hearts:guest");
      }
    } catch {
      notify("Browser tidak dapat menyimpan keranjang.");
    }
  }, [cartKey, favKey, me?.id, staff]);
  function update(value: Basket) {
    setCart(value);
    try {
      localStorage.setItem(cartKey, JSON.stringify(value));
    } catch {
      notify("Keranjang hanya tersimpan selama halaman ini terbuka.");
    }
  }
  function add(p: Product) {
    const qty = cart[p.id] || 0;
    if (qty >= Math.min(99, p.stock))
      return notify("Jumlah sudah mencapai batas stok.");
    update({ ...cart, [p.id]: qty + 1 });
    notify("Masuk keranjang · " + p.name);
  }
  function save(id: string) {
    const next = saved.includes(id)
      ? saved.filter((k) => k !== id)
      : [...saved, id];
    setSaved(next);
    try {
      localStorage.setItem(favKey, JSON.stringify(next));
    } catch {
      notify("Penyimpanan perangkat tidak tersedia.");
    }
  }
  useEffect(() => {
    if (
      !initial ||
      (!staff &&
        (!me?.id ||
          ![
            "",
            "kurir",
            "pesanan",
            "jual",
            "saldo",
            "akun",
            "keranjang",
          ].includes(page)))
    )
      return;
    let stopped = false,
      running = false;
    async function reload() {
      if (running || document.hidden || lock.current) return;
      running = true;
      try {
        const r = await refreshShop(staff);
        if (!stopped && !lock.current && r.data) setData(r.data);
      } catch {
        if (!stopped) notify("Pembaruan tertunda. Periksa jaringan.");
      } finally {
        running = false;
      }
    }
    const timer = setInterval(reload, staff ? 20000 : 7000);
    window.addEventListener("focus", reload);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [initial, page, me?.id, staff]);
  const run: Run = async (p, message, file) => {
    if (lock.current) return false;
    lock.current = true;
    wait(true);
    notify("");
    try {
      const r = await changeShop(p, file);
      if (r.error) {
        notify(r.error);
        return false;
      }
      try {
        const data = (await refreshShop(staff)).data;
        if (data) setData(data);
      } catch {
        notify("Berhasil. Muat ulang untuk melihat data terbaru.");
        return true;
      }
      notify(message || "Perubahan disimpan.");
      return true;
    } catch {
      notify("Koneksi bermasalah. Periksa riwayat sebelum mencoba lagi.");
      return false;
    } finally {
      lock.current = false;
      wait(false);
    }
  };
  const bag = d.products.filter(
    (p) =>
      p.visible &&
      cart[p.id] > 0 &&
      d.stores.some((s) => s.id === p.tenant_id && s.approved),
  );
  const store = d.stores.find((s) => s.slug === page && s.approved);
  const product = d.products.find((p) => p.id === pid && p.visible);
  const seller = d.stores.find(
    (s) => s.id === product?.tenant_id && s.approved,
  );
  const nav = [
    { key: "", label: "Jelajah", icon: House },
    { key: "simpan", label: "Favorit", icon: Heart },
    { key: "keranjang", label: "Keranjang", icon: ShoppingCart },
    { key: "pesanan", label: "Pesanan", icon: Package },
    { key: "akun", label: "Akun", icon: UserRound },
  ];
  const accountLinks = [
    { key: "pengaturan", label: "Profil dan alamat", icon: Settings },
    { key: "pesanan", label: "Riwayat pesanan", icon: ReceiptText },
    {
      key: "jual",
      label: d.mine
        ? d.stores.find((s) => s.id === d.mine)?.approved
          ? "Kelola toko"
          : "Toko · Menunggu persetujuan"
        : "Buka toko",
      icon: ShopIcon,
    },
    ...(d.stores.some((t) => t.id === d.mine && t.approved)
      ? [{ key: "saldo", label: "Saldo dan penarikan", icon: Wallet }]
      : []),
    ...(me?.courier
      ? [{ key: "kurir", label: "Pengantaran saya", icon: Truck }]
      : []),
  ];
  const logout = (
    <button
      onClick={async () => {
        await authAction("", "", "logout");
        location.assign(link());
      }}
    >
      Keluar dari OMZESHOP
    </button>
  );
  const shopPage = () => {
    if (!initial && (staff || page))
      return (
        <section className="os-panel">
          <h1>Etalase belum tersedia</h1>
          <p>Data toko belum dapat dimuat. Coba lagi nanti.</p>
          <button onClick={() => location.reload()}>Muat ulang</button>
        </section>
      );
    if (staff) return <Console d={d} run={run} notify={notify} />;
    if (d.blocked)
      return (
        <>
          <h1>Akses akun dibatasi</h1>
          {logout}
        </>
      );
    if (page === "" || page === "simpan" || store)
      return (
        <Browse
          d={d}
          store={store}
          link={link}
          favorites={saved}
          save={save}
          add={add}
          only={page === "simpan"}
          notify={notify}
        />
      );
    if (page === "produk" && product && seller)
      return (
        <>
          <section className="os-detail">
            <Photo src={product.image} alt={product.name} />
            <div>
              <a href={link(seller.slug)}>
                <ShopIcon size={18} />
                {seller.name} · {seller.city}
              </a>
              <h1>{product.name}</h1>
              <RatingLabel d={d} id={product.id} />
              <h2>{rupiah(price(product))}</h2>
              {!!product.discount && <del>{rupiah(product.price)}</del>}
              <div className="os-buy">
                <button
                  className="os-primary"
                  disabled={!product.stock || seller.id === d.mine}
                  onClick={() => {
                    try {
                      localStorage.setItem(
                        cartKey,
                        JSON.stringify({
                          ...cart,
                          [product.id]: cart[product.id] || 1,
                        }),
                      );
                      location.assign(
                        link(
                          "keranjang?beli=" + encodeURIComponent(product.id),
                        ),
                      );
                    } catch {
                      notify(
                        "Penyimpanan browser tidak tersedia. Tambahkan ke keranjang terlebih dahulu.",
                      );
                    }
                  }}
                >
                  Beli sekarang
                </button>
                <button
                  aria-label="Tambah ke keranjang"
                  disabled={!product.stock || seller.id === d.mine}
                  onClick={() => add(product)}
                >
                  <ShoppingCart size={19} /> Keranjang
                </button>
              </div>
              <details open>
                <summary>Detail produk</summary>
                <p>{product.description}</p>
              </details>
              <p>
                {product.grams} gram · Stok {product.stock}
              </p>
              <div className="os-row">
                <button
                  aria-pressed={saved.includes(product.id)}
                  onClick={() => save(product.id)}
                >
                  <Heart
                    size={16}
                    fill={saved.includes(product.id) ? "currentColor" : "none"}
                  />
                  {saved.includes(product.id) ? "Tersimpan" : "Simpan"}
                </button>
                <button
                  onClick={async () => {
                    try {
                      if (navigator.share)
                        await navigator.share({
                          title: product.name,
                          url: location.href,
                        });
                      else {
                        await navigator.clipboard.writeText(location.href);
                        notify("Tautan disalin.");
                      }
                    } catch {
                      notify("Tautan belum dibagikan.");
                    }
                  }}
                >
                  <Share2 size={16} /> Bagikan
                </button>
              </div>
              <a href={link("keranjang")}>
                Lihat keranjang <ArrowRight size={16} />
              </a>
            </div>
          </section>
          <ProductInfo d={d} p={product} s={seller} link={link} />
        </>
      );
    if (page === "keranjang")
      return (
        <>
          <h1>{direct ? "Beli sekarang" : "Keranjang"}</h1>
          {direct && (
            <a href={link("keranjang")}>
              Lihat seluruh keranjang <ArrowRight size={16} />
            </a>
          )}
          {!bag.length && (
            <p>
              Keranjang masih kosong. <a href={link()}>Jelajahi produk</a>
            </p>
          )}
          {Object.keys(cart).length > bag.length && (
            <button
              onClick={() =>
                update(Object.fromEntries(bag.map((p) => [p.id, cart[p.id]])))
              }
            >
              Hapus produk yang tidak tersedia
            </button>
          )}
          {d.stores
            .filter((s) =>
              bag.some(
                (p) => (!direct || direct === p.id) && p.tenant_id === s.id,
              ),
            )
            .map((s) => (
              <CartGroup
                key={s.id}
                s={s}
                items={bag.filter(
                  (p) => (!direct || direct === p.id) && p.tenant_id === s.id,
                )}
                cart={cart}
                update={update}
                link={link}
                d={d}
                run={run}
              />
            ))}
          <a href={link("pesanan")}>
            Lihat pesanan <ArrowRight size={15} />
          </a>
        </>
      );
    if (!sections.includes(page) || page === "produk")
      return (
        <>
          <h1>Halaman tidak tersedia</h1>
          <a href={link()}>Kembali ke beranda</a>
        </>
      );
    if (!me)
      return (
        <Login
          base={base}
          notify={notify}
          after={() =>
            location.assign(
              link(
                page === "masuk"
                  ? new URLSearchParams(location.search).get("next") ===
                    "keranjang"
                    ? "keranjang"
                    : "akun"
                  : page,
              ),
            )
          }
        />
      );
    if (page === "pesanan" || page === "kurir") {
      const rider = page === "kurir";
      const orders = d.orders.filter((o) =>
        rider
          ? o.courier === me.id && o.state === "transit"
          : o.buyer === me.id,
      );
      return (
        <>
          <h1>{rider ? "Pengantaran" : "Pesanan saya"}</h1>
          {!orders.length && <p>Belum ada pesanan.</p>}
          {orders.map((o) => (
            <Delivery
              key={o.id}
              o={o}
              role={rider ? "rider" : "buyer"}
              d={d}
              run={run}
              notify={notify}
            />
          ))}
        </>
      );
    }
    if (page === "pengaturan")
      return (
        <div className="os-settings">
          <h1>Pengaturan akun</h1>
          <ChangePassword />
          <section className="os-person">
            {d.avatar ? (
              <Photo src={d.avatar} alt="Foto profil" />
            ) : (
              <UserRound size={44} />
            )}
            <div>
              <strong>{me.name}</strong>
              <p>{me.email}</p>
            </div>
            <label>
              Ganti foto
              <input
                type="file"
                disabled={busy}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) {
                    if (file.size > 3145728)
                      return notify("Ukuran foto maksimal 3 MB.");
                    void run(
                      { op: "avatar", remove: false },
                      "Foto profil diperbarui.",
                      file,
                    );
                  }
                }}
              />
            </label>
            {d.avatar && (
              <button
                disabled={busy}
                onClick={() =>
                  void run({ op: "avatar", remove: true }, "Foto dihapus.")
                }
              >
                Hapus foto
              </button>
            )}
            <small>
              JPG, PNG atau WebP · Maks. 3 MB · Hanya terlihat oleh Anda
            </small>
          </section>
          <form
            className="os-panel"
            onSubmit={(e) =>
              void run(
                { ...collect(e), op: "profile" },
                "Profil dan alamat tersimpan.",
              )
            }
          >
            <h2>Alamat pengiriman</h2>
            {field("Nama penerima", "name", me.name)}
            {field("Nomor telepon", "phone", me.phone, "tel")}
            {field("Kota", "city", me.city)}
            {field("Kode pos", "postcode", me.postcode)}
            <label>
              Alamat pengiriman
              <textarea
                name="address"
                required
                minLength={8}
                maxLength={350}
                defaultValue={me.address}
              />
            </label>
            <button className="os-primary">Simpan perubahan</button>
            <a href={link("keranjang")}>Kembali ke keranjang</a>
          </form>
        </div>
      );
    if (
      page === "jual" ||
      (page === "saldo" &&
        d.mine &&
        !d.stores.find((t) => t.id === d.mine)?.approved)
    )
      return <Seller d={d} run={run} notify={notify} link={link} />;
    if (page === "saldo" && d.mine) return <WalletView run={run} d={d} />;
    return (
      <>
        <div className="os-person">
          {d.avatar ? (
            <Photo src={d.avatar} alt="Foto profil" />
          ) : (
            <UserRound size={40} />
          )}
          <div>
            <small>Akun belanja</small>
            <h1>{me.name}</h1>
            <p>{me.email}</p>
          </div>
          <a href={link("pengaturan")}>Edit profil</a>
        </div>
        <Credits d={d} notify={notify} run={run} />
        {accountLinks.map(({ key, label, icon: Icon }) => (
          <a className="os-menu" key={key} href={link(key)}>
            <Icon size={18} />
            {label}
            <ChevronRight size={16} />
          </a>
        ))}
        {logout}
      </>
    );
  };
  const active =
    page === "produk" || store
      ? ""
      : ["jual", "saldo", "pengaturan", "kurir", "masuk"].includes(page)
        ? "akun"
        : page;
  return (
    <div className={staff ? "os os-console" : "os"}>
      <header>
        <div>
          <a href={staff ? base : link()}>
            <Logo />
          </a>
          {staff ? (
            <strong>Admin OMZETARA</strong>
          ) : (
            <a href={link("akun")}>
              <UserRound size={17} /> {me ? "Profil" : "Masuk"}
            </a>
          )}
          <button aria-label="Muat ulang" onClick={() => location.reload()}>
            <RefreshCw size={15} />
          </button>
        </div>
      </header>
      <main
        className={
          staff || !page || store || page === "simpan" || page === "produk"
            ? ""
            : "os-small"
        }
      >
        {!initial && !staff && !page && (
          <p role="status">
            Katalog belum tersambung. Muat ulang sebentar lagi.
          </p>
        )}
        <fieldset disabled={busy}>{shopPage()}</fieldset>
      </main>
      {!staff && (
        <nav aria-label="Menu OMZESHOP">
          {nav.map(({ key, label, icon: Icon }) => (
            <a
              key={key}
              href={link(key)}
              aria-current={key === active ? "page" : undefined}
            >
              <Icon size={19} />
              {label}
              {key === "keranjang" && !!bag.length && (
                <b>{bag.reduce((n, p) => n + cart[p.id], 0)}</b>
              )}
            </a>
          ))}
        </nav>
      )}
      {(notice || busy) && (
        <div className="os-toast" role="status">
          {busy ? "Memproses…" : notice}
          {!busy && (
            <button aria-label="Tutup" onClick={() => notify("")}>
              <X size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
