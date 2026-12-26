import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle, ShieldAlert } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { buildWhatsAppHref, getMarketingSettings } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Kontak",
  description:
    "Hubungi OMZETARA untuk pertanyaan paket, bantuan operasional, privasi, atau keamanan.",
};

async function SourcePrice(){
let usd=""
try{
 const res=await fetch("https://open.er-api.com/v6/latest/USD",{next:{revalidate:21600},signal:AbortSignal.timeout(3000)})
 if(res.ok){
 const data=await res.json(),rate=data.rates?.IDR
 if(data.result==="success"&&Number.isFinite(rate)&&rate>0&&Math.abs(Date.now()-data.time_last_update_unix*1000)<259200000)
 usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(5600000/rate)
 }
}catch{/* Keep the rupiah offer visible when the exchange service is offline. */}
return <section className="card-base p-4 text-sm"><h2 className="font-semibold">Lisensi kode sumber OMZETARA</h2><p className="my-2 text-xl font-semibold">Rp5.600.000 {usd&&<span className="text-sm text-muted">≈ {usd} USD</span>}</p><p>Hubungi Admin OMZETARA untuk cakupan lisensi dan penawaran. Harga acuan dalam rupiah.</p><small>{usd?"Estimasi kurs":"Kurs sementara tidak tersedia"} · <a className="underline" href="https://www.exchangerate-api.com">ExchangeRate-API</a></small></section>
}
export default async function ContactPage() {
  const settings = await getMarketingSettings();
  const whatsapp = buildWhatsAppHref(
    settings?.sales_whatsapp,
    "Halo OMZETARA, saya ingin bertanya. Referensi: WEB-CONTACT.",
  );
  const supportEmail = settings?.support_email;

  return (
    <div className="mx-auto max-w-content px-4 py-14 sm:px-6 lg:py-20">
      <div className="grid gap-10">
        <div>
          <p className="eyebrow">Kontak</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Bicara langsung dengan tim.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted">
            Untuk pertanyaan paket, aktivasi lisensi, kendala operasional, permintaan data,
            atau laporan keamanan. Pembelian lisensi dan aktivasi dilakukan manual setelah
            verifikasi.
          </p>

          <div className="mt-8 space-y-3"><SourcePrice/>
            <div className="card-base flex items-start gap-3 p-4">
              <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-ink">WhatsApp penjualan & dukungan</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Cara tercepat untuk pertanyaan paket dan bantuan awal.
                </p>
                <div className="mt-3">
                  {whatsapp ? (
                    <ButtonLink href={whatsapp} external size="sm" variant="primary">
                      Buka WhatsApp
                    </ButtonLink>
                  ) : (
                    <p className="rounded border border-line bg-paper px-3 py-2 text-xs leading-5 text-muted">
                      Silakan gunakan kanal kontak resmi yang tersedia di halaman ini.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="card-base flex items-start gap-3 p-4">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <div>
                <h2 className="text-sm font-semibold text-ink">Surel</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Untuk permintaan formal, privasi, atau dokumen.
                </p>
                <p className="mt-2 text-sm font-medium text-ink">
                  {supportEmail ? (
                    <a href={`mailto:${supportEmail}`} className="hover:underline">
                      {supportEmail}
                    </a>
                  ) : (
                    "Silakan gunakan kanal kontak resmi yang tersedia di halaman ini."
                  )}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Email dukungan dapat diubah oleh pengelola platform.
                </p>
              </div>
            </div>

            <div className="card-base flex items-start gap-3 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <div>
                <h2 className="text-sm font-semibold text-ink">Keamanan dan privasi</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Laporkan dugaan kebocoran atau penyalahgunaan melalui kanal kontak
                  resmi. Jangan kirim kata sandi, token, atau data pembayaran sensitif.
                  Permintaan data pribadi juga dapat diajukan melalui halaman Kontak.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded border border-line bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">Sebelum menghubungi</h2>
          <ul className="mt-3 space-y-2 text-[13px] leading-6 text-muted">
            <li>
              Baca{" "}
              <Link href="/faq" className="text-accent hover:underline">FAQ</Link>{" "}
              untuk pertanyaan umum.
            </li>
            <li>
              Untuk aktivasi, siapkan nama toko dan bukti pembayaran yang relevan. Jangan
              kirim PIN/OTP.
            </li>
            <li>
              Untuk kendala kamera, pastikan halaman dibuka lewat HTTPS dan izin kamera
              diberikan.
            </li>
            <li>
              Waktu respons dapat berbeda di luar jam kerja. Tidak ada SLA yang dijanjikan
              pada halaman ini.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
