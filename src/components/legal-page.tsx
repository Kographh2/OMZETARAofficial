import Link from "next/link";
import type { LegalDocument } from "@/content/legal";

const EFFECTIVE_DATE = "13 Desember 2026";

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
        </aside>

        <article>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {document.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted">{document.summary}</p>
          <p className="mt-2 text-xs text-muted">
            Versi {document.version} · Berlaku sejak {EFFECTIVE_DATE} · Terakhir diperbarui: {EFFECTIVE_DATE}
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
            Pertanyaan tentang dokumen ini? Gunakan{" "}
            <Link href="/contact" className="font-medium text-accent hover:underline">
              halaman Kontak
            </Link>
            .
          </div>
        </article>
      </div>
    </div>
  );
}
