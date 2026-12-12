import "server-only";
import { getSalesWhatsAppNumber, isSupabaseConfigured } from "@/lib/config";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import type { Plan, PlatformSettings } from "@/lib/types";

export async function getPublicPlans(): Promise<Plan[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase
      .from("plans")
      .select("*")
      .eq("is_active", true)
      .eq("is_public", true)
      .order("sort_order", { ascending: true });
    return (data as Plan[] | null) ?? [];
  } catch {
    return [];
  }
}

export async function getMarketingSettings(): Promise<Pick<
  PlatformSettings,
  "sales_whatsapp" | "support_email" | "trial_days" | "bonus_days" | "bonus_enabled"
> | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("platform_settings")
      .select("sales_whatsapp, support_email, trial_days, bonus_days, bonus_enabled")
      .eq("id", 1)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

export function getSupportWhatsApp(): string | null {
  return getSalesWhatsAppNumber();
}

export function buildWhatsAppHref(number: string | null | undefined, message: string): string | null {
  const digits = (number || "").replace(/[^\d]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function planLeadMessage(planCode: string, planName: string): string {
  return `Halo OMZETARA, saya ingin bertanya tentang paket ${planName} (kode: ${planCode}). Referensi: WEB-${planCode.toUpperCase()}.`;
}

export function planPriceLabel(plan: Pick<Plan, "price_idr" | "code">): string {
  if (plan.code === "enterprise" || plan.price_idr === 0) return "Hubungi kami";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(plan.price_idr);
}

export function planQuotaSummary(plan: Plan): string[] {
  const items: string[] = [];
  if (plan.max_branches !== null) items.push(`${plan.max_branches} outlet`);
  if (plan.max_cashiers !== null) items.push(`${plan.max_cashiers} akun kasir`);
  if (plan.max_products !== null) items.push(`${plan.max_products.toLocaleString("id-ID")} produk`);
  if (items.length === 0) items.push("Kuota sesuai kebutuhan");
  return items;
}
