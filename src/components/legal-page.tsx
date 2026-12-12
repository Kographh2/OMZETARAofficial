import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { LegalDocument } from "@/content/legal";

export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <div className="mx-auto max-w-content px-4 py-12 sm:px-6 lg:py-16">
      <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <p className="eyebrow">Dokumen legal</p>
          <nav className="mt-3 space-y-1 text-sm" aria-label="Dokumen legal">
            {[
              ["/terms", "Ketentuan Layanan"],
              ["/privacy", "Kebijakan Privasi"],
              ["/subscription-policy", "Lisensi & Langganan"],
              ["/refund-policy", "Refund & Pembatalan"],
              ["/acceptable-use", "Penggunaan yang Dapat Diterima"],
              ["/scanner-policy", "Perangkat Pemindai"],
              ["/data-processing", "Pemrosesan Data"],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={
                  href === document.slug
                    ? "block rounded border border-line bg-white px-2.5 py-1.5 font-medium text-ink"
                    : "block rounded px-2.5 py-1.5 text-muted hover:bg-white hover:text-ink"
                }
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="mt-5 rounded border border-warning/25 bg-warningSoft p-3 text-xs leading-5 text-warning">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              Template — review required
            </div>
            <p className="mt-1 opacity-90">
              Dokumen ini adalah kerangka, bukan nasihat hukum. Ganti placeholder dan
              mintakan tinjauan hukum sebelum produksi.
            </p>
          </div>
        </aside>

        <article>
          <div className="rounded border border-warning/25 bg-warningSoft px-4 py-3 text-[13px] leading-6 text-warning">
            <strong>Template — wajib ditinjau tim hukum.</strong> Placeholder seperti
            [NAMA BADAN HUKUM], [ALAMAT USAHA], dan [KONTAK] tidak boleh dibiarkan pada
            layanan produksi. Tidak ada klaim sertifikasi kepatuhan dalam dokumen ini.
          </div>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {document.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted">{document.summary}</p>
          <p className="mt-2 text-xs text-muted">
            Versi draf: {document.version} · Tanggal efektif: [FILL IN] · Terakhir diperbarui: [FILL IN]
          </p>

          <div className="prose-legal mt-8 max-w-prose">
            {document.sections.map((section) => (
              <section key={section.title} id={section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p key={`${section.title}-p-${index}`}>{paragraph}</p>
                ))}
                {section.bullets ? (
                  <ul>
                    {section.bullets.map((bullet, index) => (
                      <li key={`${section.title}-b-${index}`}>{bullet}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>

          <div className="mt-10 rounded border border-line bg-white p-4 text-sm leading-6 text-muted">
            Pertanyaan tentang dokumen ini: [EMAIL LEGAL/RESMI] · [WHATSAPP DUKUNGAN].
            Lihat juga{" "}
            <Link href="/contact" className="font-medium text-accent hover:underline">
              halaman kontak
            </Link>
            .
          </div>
        </article>
      </div>
    </div>
  );
}
