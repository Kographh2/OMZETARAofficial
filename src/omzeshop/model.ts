export const sections = [
  "produk",
  "keranjang",
  "pesanan",
  "akun",
  "jual",
  "kurir",
  "masuk",
  "pengaturan",
  "saldo",
  "simpan",
  "omzeshop",
  "login",
  "api",
  "brand",
  "auth",
  "status",
  "maintenance",
  "icons",
  "downloads",
  "events",
  "super-admin",
  "order",
  "_next",
  "admin",
  "pos",
  "scanner",
  "dashboard",
  "robots",
  "v1",
];
export const categories = [
  "Makanan",
  "Minuman",
  "Busana",
  "Rumah",
  "Elektronik",
  "Perawatan",
  "Hobi",
  "Lainnya",
] as const;
export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  postcode: string;
  address: string;
  blocked: boolean;
  courier: boolean;
};
export type Store = {
  id: string;
  name: string;
  slug: string;
  city: string;
  description: string;
  approved: boolean;
  owner_id?: string;
};
export type Product = {
  id: string;
  tenant_id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  grams: number;
  image: string;
  discount: number;
  visible: boolean;
};
export type Line = Pick<Product, "id" | "name" | "image" | "price"> & {
  qty: number;
};
export type Carrier = "JNE" | "J&T" | "Lokal";
export type Rules = {
  jne: number;
  jnt: number;
  local_rate: number;
  promo: number;
  cap: number;
  budget: number;
};
export type Order = {
  qr_locked?: boolean;
  method: "qris" | "omzepay" | "alfamart" | "indomaret";
  id: string;
  tenant_id: string;
  buyer: string;
  state: "pending" | "packing" | "transit" | "completed" | "cancelled";
  carrier: Carrier;
  items: Line[];
  recipient: User;
  tracking: string | null;
  courier: string | null;
  lat: number | null;
  lng: number | null;
  located: string | null;
  total: number;
  subsidy: number;
  goods: number;
  shipping: number;
  grams: number;
  fee: number;
  created_at: string;
};
export type Payout = {
  id: string;
  tenant_id: string;
  amount: number;
  state: "queued" | "approved" | "sent" | "rejected";
  queue: number;
  destination: string;
  ref: string | null;
  due: string;
};
export type Ledger = {
  tenant_id: string;
  id: number;
  kind: "sale" | "hold" | "release";
  amount: number;
  created_at: string;
  sale: string | null;
};
export type AccountEntry = {
  id: string;
  amount: number;
  channel: string;
  status: string;
  created: string;
  expires?: string;
  bank?: string;
  email?: string;
  name?: string;
};
export type Data = {
  reviewPolicy?: { enabled: boolean; revision: string };
  decisions?: Record<
    string,
    "pending" | "manual" | "held" | "approved" | "automatic"
  >;
  wallet?: {
    config?: { revision: string; deposits: boolean; withdrawals: boolean };
    available: number;
    held: number;
    qris: boolean;
    retail: boolean;
    withdraw: boolean;
    history: AccountEntry[] | null;
    queue?: AccountEntry[] | null;
  };
  ratings?: {
    counts: Record<string, Record<number, number>> | null;
    mine: Record<string, number> | null;
    recent:
      | { product: string; stars: number; body: string; created_at: string }[]
      | null;
  };
  avatar?: string;
  history?: { tenant_id: string; amount: number; created_at: string }[];
  links?: Record<
    string,
    {
      bound: boolean;
      active: boolean;
      bank: boolean;
      choices?: { name: string; id: string; main: boolean }[] | null;
    }
  >;
  wallets?:
    | {
        qris: boolean;
        retail: boolean;
        store: string;
        credit: boolean;
        balance: number;
      }[]
    | null;
  reviews?:
    { store: string; ref: string; amount: number; status: string }[] | null;
  me: User | null;
  blocked?: boolean;
  mine: string | null;
  stores: Store[];
  products: Product[];
  orders: Order[];
  accounts: User[];
  ledger: Ledger[];
  payouts: Payout[];
  rules: Rules;
};
export const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
export const date = (s: string) =>
  new Date(s).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }) + " WIB";
export const price = (p: Product) =>
  p.price - Math.floor((p.price * p.discount) / 100);
export function quote(
  lines: { product: Product; qty: number }[],
  carrier: Carrier,
  r: Rules,
) {
  const grams = lines.reduce((n, l) => n + l.product.grams * l.qty, 0);
  const goods = lines.reduce((n, l) => n + price(l.product) * l.qty, 0);
  const shipping =
    Math.ceil(grams / 1000) *
    (carrier === "JNE" ? r.jne : carrier === "J&T" ? r.jnt : r.local_rate);
  const subsidy = Math.min(
    r.cap,
    r.budget,
    Math.floor((goods * r.promo) / 100),
  );
  return {
    grams,
    goods,
    shipping,
    subsidy,
    total: goods + shipping + 50 - subsidy,
  };
}
export const orderStatus = {
  pending: "Menunggu pembayaran",
  packing: "Sedang dikemas",
  transit: "Dalam pengiriman",
  completed: "Diterima",
  cancelled: "Dibatalkan",
};
export const payoutStatus = {
  queued: "Mengantre",
  approved: "Disetujui",
  sent: "Transfer tercatat",
  rejected: "Ditolak",
};
export const balance = (entries: Ledger[]) =>
  entries.reduce((n, e) => n + e.amount, 0);
export const short = (s: string) => s.slice(0, 8).toUpperCase();
