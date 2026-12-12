/**
 * Storefront branding resolution based on the tenant's subscription plan.
 *
 * Starter keeps the Omzetara platform wordmark. Growth, Business and Enterprise
 * are white-label: the tenant's configured logo (or its name as fallback) is
 * used and the Omzetara logo is never rendered on the public storefront.
 */
export const STARTER_PLAN_CODE = "starter";

export interface StorefrontBrandInput {
  tenantName: string;
  planCode: string | null;
  logoUrl: string | null;
}

export interface StorefrontBrand {
  planCode: string | null;
  isStarter: boolean;
  /** True only for Starter: the Omzetara platform wordmark is allowed. */
  showPlatformLogo: boolean;
  brandName: string;
  logoUrl: string | null;
}

export function resolveStorefrontBrand(input: StorefrontBrandInput): StorefrontBrand {
  const planCode = input.planCode ?? null;
  const isStarter = planCode === STARTER_PLAN_CODE;

  return {
    planCode,
    isStarter,
    showPlatformLogo: isStarter,
    brandName: input.tenantName,
    logoUrl: input.logoUrl,
  };
}

export function brandInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "T";
  return trimmed.slice(0, 2).toUpperCase();
}