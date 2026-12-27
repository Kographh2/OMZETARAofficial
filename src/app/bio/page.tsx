import { pageMetadata } from "@/lib/public-search";
import { icons, ArrowUpRight } from "lucide-react";
import { MotionLogo } from "@/components/brand-opening";
import { getBio } from "@/lib/publications";
export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/bio");
export default async function Bio() {
  const bio = await getBio();
  return (
    <main className="min-h-dvh bg-[#f7f9fc] px-5 pb-12 text-[#0b1d43]">
      <header className="mx-auto flex max-w-4xl items-center justify-between border-b border-slate-200 py-6">
        <span className="text-xs font-bold tracking-widest">TAUTAN RESMI</span>
        <MotionLogo className="w-36 bg-transparent grayscale sm:w-44" />
      </header>
      <section className="mx-auto max-w-md py-14 sm:py-20">
        <h1 className="break-words text-4xl font-extrabold tracking-tight">
          {bio.title}
        </h1>
        <p className="mb-9 mt-3 whitespace-pre-line break-words text-lg text-slate-600">
          {bio.text}
        </p>
        <nav aria-label="Tautan resmi" className="space-y-3">
          {bio.links.map((l, i) => {
            const Icon = icons[l.icon as keyof typeof icons];
            return (
              <a
                key={i}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  "flex items-center gap-4 rounded-xl border p-5 font-semibold transition hover:-translate-y-0.5 focus-visible:outline-offset-4 " +
                  (i
                    ? "border-slate-200 bg-white hover:border-blue-400"
                    : "border-blue-700 bg-blue-700 text-white")
                }
              >
                <Icon className="shrink-0" size={23} />
                <span className="min-w-0 flex-1 break-words">{l.label}</span>
                <ArrowUpRight size={18} />
              </a>
            );
          })}
        </nav>
        <footer className="mt-12 border-t pt-5 text-sm text-slate-500">
          © OMZETARA · Urusan jualan, beres.
        </footer>
      </section>
    </main>
  );
}
