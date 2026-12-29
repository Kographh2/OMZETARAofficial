import Link from "next/link";
import {brandedQr} from "@/lib/branded-qr";
import { redirect } from "next/navigation";

import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { getPublicPlans } from "@/lib/public-data";
import { formatIDR, formatDateTime } from "@/lib/utils";
import {CheckInvoice} from "./check-invoice"
import {PayTicket,PayChoices} from "@/components/pay-ticket"
import { checkout,channelCare } from "@/lib/payments/billing";
import { SubmitButton } from "@/components/ui/submit-button";
import { rateLimit } from "@/lib/rate-limit";

async function order(f: FormData) {
  "use server";
  const c = await requireTenantAdmin();
  let url = "/lisensi?error=1";
  try {
    if (!rateLimit("license:" + c.user.id, 8, 60000).ok) throw Error();
    const x = await checkout(
      createAdminClient(),
      c.tenant.id,
      c.user.id,
      String(f.get("plan")),
      null,
      String(f.get("channel")),
      Number(f.get("quote")),
    );
    url = "/lisensi?invoice=" + x.id;
  } catch {}
  redirect(url);
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; invoice?: string; error?: string }>;
}) {
  const c = await requireTenantAdmin(),
    q = await searchParams;
  if (c.user.id !== c.tenant.owner_user_id)
    return <p>Hanya pemilik toko yang dapat memesan lisensi.</p>;
  const db = createAdminClient();
  const care=await channelCare(db)
  const [plans, s, claim, last] = await Promise.all([
    getPublicPlans(),
    db
      .from("platform_settings")
      .select("growth_months,bonus_days,bonus_enabled")
      .eq("id", 1)
      .single(),
    db
      .from("growth_claims")
      .select("actor")
      .eq("actor", c.user.id)
      .maybeSingle(),
    db
      .from("billing_orders")
      .select("*")
      .eq("tenant_id", c.tenant.id)
      .not("plan_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!s.data || claim.error || last.error)
    return (
      <p role="alert">Checkout belum tersedia. Periksa konfigurasi database.</p>
    );
  const eligible = !claim.data && !c.license ? s.data.growth_months : 0;
  const list = plans.filter((p) => p.price_idr > 0);
  const p = list.find((p) => p.code === (q.plan || "growth")) ?? list[0];
  if (!p) return <p>Belum ada paket yang dapat dipesan.</p>;
  if (q.plan && !list.some((item) => item.code === q.plan))
    return (
      <Link href="/lisensi">
        Paket tidak tersedia. Lihat pilihan paket lain →
      </Link>
    );
  const free = p.code === "growth" && eligible > 0,
    x = last.data;
  const pending =
    x &&
    (x.state === "pending"
      ? Date.parse(x.expires) > Date.now()
      : x.state === "creating" &&
        Date.now() - Date.parse(x.created_at) < 300000);
  const paid = x?.state === "paid" && x.id === q.invoice;
  const barcode=pending&&["ALFAMART","INDOMARET"].includes(x.channel)&&typeof x.code==="string"&&/^[0-9A-Za-z-]{3,64}$/.test(x.code)
    ?await import("bwip-js/node").then(async ({default:b})=>"data:image/png;base64,"+(await b.toBuffer({bcid:"code128",text:x.code,scale:4,height:18,paddingwidth:14,paddingheight:3,backgroundcolor:"FFFFFF"})).toString("base64")).catch(()=>undefined)
    :undefined;
  const img =
    pending && x.channel === "QRIS" && x.code
      ? await brandedQr(x.code)
      : null;
  return (
    <div className="mx-auto max-w-4xl space-y-5 py-4">
      <header>
        <p className="text-sm text-muted">{c.tenant.name} · Lisensi toko</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {paid
            ? "Lisensi aktif"
            : pending
              ? "Selesaikan pembayaran"
              : "Pilih paket toko"}
        </h1>
      </header>
      {q.error && (
        <p role="alert" className="text-red-700">
          Tagihan belum dapat dikonfirmasi. Periksa status sebelum mencoba lagi.
        </p>
      )}
      {!paid&&!pending&&x?.id===q.invoice&&x?.expires&&Date.parse(x.expires)<=Date.now()&&<p role="status" className="rounded border p-4">Tagihan kedaluwarsa. Jika sudah membayar, periksa status sebelum memesan ulang.</p>}
      {paid ? (
        <div className="card-base space-y-4 p-6">
          <p>
            {formatIDR(x.amount)} · {x.months} bulan
          </p>
          <p>
            Berlaku sampai{" "}
            {c.license?.expires_at && formatDateTime(c.license.expires_at)}
          </p>
          <Link className="text-accent" href="/dashboard">
            Buka dashboard →
          </Link>
        </div>
      ) : pending ? (
        <div className="card-base space-y-4 p-6">
          <CheckInvoice/>
          <strong>
            {list.find((p) => p.id === x.plan_id)?.name} · {x.channel}
          </strong>
          {x.state === "creating" ? (
            <p>Menyiapkan tagihan. Periksa kembali dalam beberapa saat.</p>
          ) : (
            <>
              <PayTicket barcode={barcode} channel={x.channel} amount={x.expected} code={x.code} image={img} fee={x.fee} expires={x.expires} live={x.live}/>
            </>
          )}
          <a
            href={"/lisensi?invoice=" + x.id}
            className="inline-block text-accent underline"
          >
            Periksa pembayaran
          </a>
        </div>
      ) : (
        <div className="grid items-start gap-5 md:grid-cols-2">
          <div className="space-y-3">
            {list.map((item) => (
              <Link
                key={item.id}
                href={"/lisensi?plan=" + item.code}
                className={
                  "block rounded-lg border bg-white p-5 " +
                  (item.id === p.id
                    ? "border-accent ring-1 ring-accent"
                    : "border-line")
                }
              >
                <div className="flex justify-between gap-2">
                  <strong>{item.name}</strong>
                  {formatIDR(item.price_idr)}/bulan
                </div>
                <p className="mt-2 text-sm text-muted">{item.description}</p>
                {!!eligible && item.code === "growth" && (
                  <p className="mt-3 font-semibold text-accent">
                    {eligible} bulan pertama Rp0
                  </p>
                )}
              </Link>
            ))}
          </div>
          <form action={order} className="card-base space-y-4 p-5">
            <input type="hidden" name="plan" value={p.id} />
            <input type="hidden" name="quote" value={free ? 0 : p.price_idr} />
            <h2 className="text-lg font-semibold">Ringkasan pesanan</h2>
            <div className="flex justify-between">
              {p.name} · {free ? eligible : 1} bulan
              <span>{formatIDR(p.price_idr * (free ? eligible : 1))}</span>
            </div>
            {free ? (
              <>
                <div className="flex justify-between text-accent">
                  Promo pengguna baru
                  <span>−{formatIDR(p.price_idr * eligible)}</span>
                </div>
                <input type="hidden" name="channel" value="FREE" />
              </>
            ) : (
              <PayChoices care={care}/>
            )}
            <div className="flex justify-between border-t border-line pt-4 font-semibold">
              Total lisensi<span>{formatIDR(free ? 0 : p.price_idr)}</span>
            </div>
            {!free && s.data.bonus_enabled && s.data.bonus_days > 0 && (
              <p className="text-sm">
                Bonus {s.data.bonus_days} hari jika belum pernah digunakan.
              </p>
            )}
            <p className="text-xs leading-5 text-muted">
              {free
                ? "Sekali per pemilik. Tidak ada perpanjangan otomatis."
                : "Biaya VA atau gerai mengikuti kanal pembayaran. Lisensi aktif setelah pembayaran terverifikasi."}
            </p>
            <SubmitButton disabled={!free&&care.va&&care.qris&&care.retail} className="w-full" pendingLabel="Memproses…">
              {free ? "Aktifkan Growth Rp0" : "Buat tagihan"}
            </SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}
