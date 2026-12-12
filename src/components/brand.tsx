import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandWordmark({
  href = "/",
  className,
  compact = false,
  tone = "dark",
}: {
  href?: string;
  className?: string;
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex shrink-0 items-center gap-2.5", className)}
      aria-label="OMZETARA"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/omzetara-mark.svg"
        alt=""
        width={32}
        height={32}
        className={cn("shrink-0", compact ? "h-6 w-6" : "h-8 w-8")}
      />
      <span
        className={cn(
          "font-extrabold leading-none tracking-[-0.055em]",
          compact ? "text-[16px]" : "text-[19px]",
          tone === "light" ? "text-white" : "text-ink",
        )}
      >
        OMZETARA
      </span>
    </Link>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/brand/omzetara-app-icon.svg"
      alt=""
      width={32}
      height={32}
      className={cn("inline-block shrink-0", className)}
      aria-hidden
    />
  );
}

export function Tagline({ className }: { className?: string }) {
  return <p className={cn("text-sm text-muted", className)}>Urusan jualan, beres.</p>;
}
