export function OrderLoadingScreen({
  label = "Menyiapkan menu",
  detail = "Mengambil menu dan status toko.",
}: {
  label?: string;
  detail?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-paper px-6"
      role="status"
      aria-live="polite"
    >
      <div className="relative h-24 w-24">
        <span className="absolute inset-0 rounded-full border border-accent/15" aria-hidden />
        <span
          className="absolute inset-0 animate-brand-orbit rounded-full border-2 border-transparent border-t-accent/80 border-r-accent/30"
          aria-hidden
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/omzetara-mark.svg"
          alt=""
          width={96}
          height={96}
          className="absolute inset-3 h-[4.5rem] w-[4.5rem] animate-brand-breathe"
        />
      </div>
      <p className="mt-6 text-sm font-semibold tracking-tight text-ink">{label}…</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
      <div className="mt-5 h-1 w-44 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full w-1/2 animate-brand-sweep rounded-full bg-accent" />
      </div>
      <p className="mt-8 text-2xs uppercase tracking-[0.18em] text-muted">OMZETARA</p>
    </div>
  );
}
