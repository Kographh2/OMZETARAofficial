import Link from "next/link";
export function AppQrisSettings({platform=false}:{platform?:boolean}) {
  return <section id="qris" className="rounded-xl border border-line p-5">
    <h2 className="font-semibold">QRIS dan Virtual Account</h2>
    <p className="my-2 text-sm text-muted">{platform?"Atur izin pembayaran setiap toko.":"Pilih metode pembayaran untuk web dan setiap cabang."}</p>
    <Link className="text-sm font-semibold underline" href={platform?"/super-admin/merchant":"/pembayaran"}>Atur metode pembayaran</Link>
  </section>
}
