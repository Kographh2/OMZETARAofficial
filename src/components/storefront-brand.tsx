import { BrandWordmark } from "@/components/brand";
import { brandInitials, type StorefrontBrand } from "@/lib/storefront-brand";
import { cn } from "@/lib/utils";

/**
 * Public storefront brand mark.
 *
 * Starter renders the Omzetara wordmark. Growth+ renders the tenant logo when
 * configured, or the tenant name/initials as fallback — never the Omzetara logo.
 */
export function StorefrontBrandMark({
  brand,
  compact = false,
}: {
  brand: StorefrontBrand;
  compact?: boolean;
}) {
  if (brand.showPlatformLogo) {
    return <BrandWordmark compact={compact} />;
  }

  if (brand.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logoUrl}
        alt={`Logo ${brand.brandName}`}
        className={cn("shrink-0 object-contain", compact ? "h-8 w-8" : "h-10 w-10")}
      />
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded border border-line bg-white font-bold text-ink",
          compact ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm",
        )}
      >
        {brandInitials(brand.brandName)}
      </span>
      <span
        className={cn(
          "truncate font-semibold tracking-tight text-ink",
          compact ? "text-xs" : "text-sm",
        )}
      >
        {brand.brandName}
      </span>
    </span>
  );
}