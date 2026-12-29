export const APP_NAME = "OMZETARA";
export const APP_TAGLINE = "Urusan jualan, beres.";
export const APP_TIMEZONE = "Asia/Jakarta";
export const CURRENCY = "IDR";

export const STORAGE_BUCKET = "tenant-assets";

export const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const ALLOWED_FONT_TYPES = [
  "font/ttf",
  "font/otf",
  "application/x-font-ttf",
  "application/x-font-opentype",
  "application/octet-stream",
] as const;

export const CURATED_GOOGLE_FONTS = [
  { family: "Plus Jakarta Sans", stack: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" },
  { family: "Inter", stack: "'Inter', ui-sans-serif, system-ui, sans-serif" },
  { family: "Manrope", stack: "'Manrope', ui-sans-serif, system-ui, sans-serif" },
  { family: "DM Sans", stack: "'DM Sans', ui-sans-serif, system-ui, sans-serif" },
  { family: "Source Sans 3", stack: "'Source Sans 3', ui-sans-serif, system-ui, sans-serif" },
  { family: "Lora", stack: "'Lora', Georgia, serif" },
] as const;

export const RESERVED_SLUGS = [
  "admin",
  "api",
  "app",
  "order",
  "login",
  "logout",
  "daftar",
  "register",
  "dashboard",
  "super-admin",
  "scanner",
  "pricing",
  "lisensi",
  "pembayaran",
  "survei",
  "features",
  "faq",
  "contact",
  "terms",
  "privacy",
  "subscription-policy",
  "refund-policy",
  "acceptable-use",
  "scanner-policy",
  "status",
  "help",
  "pos",
  "products",
  "orders",
  "settings",
  "onboarding",
  "auth",
];

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getScannerUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SCANNER_URL;
  if (configured) return configured.replace(/\/$/, "");
  return getAppUrl();
}

export function getSalesWhatsAppNumber(): string | null {
  const raw = process.env.NEXT_PUBLIC_SALES_WHATSAPP_NUMBER?.replace(/[^\d]/g, "");
  return raw ? raw : null;
}

export function getRootDomain(): string | null {
  const raw = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  return raw ? raw.replace(/^www\./, "") : null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

export function getPublicSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function getApiBaseUrl(): string {
  const configured = process.env.API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    throw new Error("API_BASE_URL belum dikonfigurasi untuk production.");
  }
  return "http://localhost:3001";
}

export function scannerPairUrl(token: string): string {
  return `${getScannerUrl()}/scanner/pair/${encodeURIComponent(token)}`;
}

export function publicOrderUrl(slug: string): string {
  return `${getAppUrl()}/order/${encodeURIComponent(slug)}`;
}
