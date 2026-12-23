import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Expand } from "lucide-react";

type Chapter = {id:string; title:string; image:string; alt:string; steps:string[]; width?:number; height?:number};

export function Guide({title, description, chapters}: {title:string; description:string; chapters:Chapter[]}) {
  return (
    <div id="awal" className="mx-auto max-w-content px-4 pb-20 sm:px-6">
      <header className="border-b border-line py-9 sm:py-12">
        <p className="flex items-center gap-2 text-sm font-semibold text-accent">
          <BookOpen size={18} aria-hidden /> <Link href="/panduan" className="hover:underline">Semua panduan</Link>
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Panduan {title}</h1>
        <p className="mt-3 max-w-2xl leading-7 text-muted">{description} Pilih gambar untuk melihat ukuran penuh. Data pada gambar sudah disamarkan.</p>
      </header>
      <div className="grid gap-8 pt-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label="Daftar isi panduan" className="self-start lg:sticky lg:top-24">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Daftar isi</h2>
          <ol className="border-l border-line">
            {chapters.map(({ id, title }, i) => (
              <li key={id}><a className="flex gap-3 py-2 pl-4 text-sm font-medium text-ink hover:text-accent hover:underline" href={`#${id}`}>
                <span className="tabular-nums text-muted">0{i+1}</span>{title}
              </a></li>
            ))}
          </ol>
          <Link href="/login" className="mt-5 inline-flex items-center gap-2 rounded bg-ink px-4 py-2 text-sm font-medium text-white">Masuk ke toko <ArrowUpRight size={16} aria-hidden /></Link>
        </nav>
        <article className="min-w-0">
          {chapters.map(({ id, title, steps, image, alt, width, height }, i) => (
            <section id={id} key={id} className="mb-10 scroll-mt-24 border-b border-line pb-9">
              <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-ink">
                <span className="rounded bg-ink px-2 py-1 text-sm tabular-nums text-white">0{i+1}</span>{title}
              </h2>
              <ol className="my-5 list-decimal space-y-2 pl-5 leading-7 text-ink marker:text-muted">
                {steps.map(step => <li key={step} className="pl-1">{step}</li>)}
              </ol>
              <figure>
                <a href={`/panduan/${image}.png`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-md border border-line hover:border-accent">
                  <Image src={`/panduan/${image}.png`} alt={alt} width={width ?? 1360} height={height ?? 840} className="mx-auto h-auto max-w-full" unoptimized priority={i===0} />
                  <span className="flex items-center justify-between gap-2 border-t border-line bg-white px-3 py-2 text-sm text-muted">
                    {image === "monitor" ? "Simulasi QRIS · Jangan dibayar" : image === "pairing" ? "Contoh pairing · Jangan dipindai" : "Tampilan web"}
                    <span className="inline-flex items-center gap-1 font-medium text-accent"><Expand size={14} aria-hidden /> Perbesar<span className="sr-only"> di tab baru</span></span>
                  </span>
                </a>
              </figure>
            </section>
          ))}
          <div className="flex justify-between text-sm font-medium text-accent">
            <a href="#awal">Kembali ke atas</a>
            <Link href="/contact">Hubungi tim OMZETARA</Link>
          </div>
        </article>
      </div>
    </div>
  );
}
