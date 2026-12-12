import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getPlatformAdmin, getSessionUser } from "@/lib/auth";
import { computeTenantAccess } from "@/lib/licensing";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { defaultTenantSettings } from "@/lib/tenant-defaults";
import type {
  License,
  Plan,
  PlatformSettings,
  Profile,
  StoreCustomization,
  Tenant,
  TenantAccess,
  TenantContext,
  TenantMembership,
  TenantSettings,
} from "@/lib/types";

const FALLBACK_PLATFORM_SETTINGS: PlatformSettings = {
  id: 1,
  trial_days: 90,
  grace_days: 7,
  bonus_days: 60,
  bonus_enabled: true,
  sales_whatsapp: null,
  support_email: null,
  maintenance_mode: false,
  updated_at: new Date(0).toISOString(),
};

export const getPlatformSettings = cache(async (): Promise<PlatformSettings> => {
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("platform_settings").select("*").eq("id", 1).maybeSingle();
    return (data as PlatformSettings | null) ?? FALLBACK_PLATFORM_SETTINGS;
  } catch {
    return FALLBACK_PLATFORM_SETTINGS;
  }
});

export async function loadTenantContext(userId: string): Promise<TenantContext | null> {
  const supabase = await createServerSupabase();

  const { data: membershipData } = await supabase
    .from("tenant_memberships")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const membership = membershipData as TenantMembership | null;
  if (!membership) return null;

  const { data: tenantData } = await supabase
    .from("tenants")
    .select("*")
    .eq("id", membership.tenant_id)
    .maybeSingle();
  const tenant = tenantData as Tenant | null;
  if (!tenant) return null;

  const admin = createAdminClient();
  const { data: licenseData } = await admin
    .from("licenses")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const license = licenseData as License | null;

  let plan: Plan | null = null;
  if (license?.plan_id) {
    const { data: planData } = await admin
      .from("plans")
      .select("*")
      .eq("id", license.plan_id)
      .maybeSingle();
    plan = planData as Plan | null;
  }

  const [settingsResult, customizationResult, profileResult, platformSettings] = await Promise.all([
    supabase.from("tenant_settings").select("*").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("store_customizations").select("*").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    getPlatformSettings(),
  ]);

  const settings =
    (settingsResult.data as TenantSettings | null) ?? defaultTenantSettings(tenant.id);
  const customization = (customizationResult.data as StoreCustomization | null) ?? null;
  const profile = (profileResult.data as Profile | null) ?? null;

  const access: TenantAccess = computeTenantAccess({
    tenantStatus: tenant.status,
    license,
    planCode: plan?.code ?? null,
    planName: plan?.name ?? null,
    graceDays: platformSettings.grace_days,
  });

  return {
    user: { id: userId },
    profile,
    tenant,
    membership,
    license,
    access,
    settings,
    customization,
    plan,
    isAdmin: membership.role === "tenant_admin",
  };
}

export async function requireTenantContext(): Promise<TenantContext> {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const context = await loadTenantContext(user.id);
  if (!context) {
    const admin = await getPlatformAdmin(user.id);
    if (admin) redirect("/super-admin");
    redirect("/onboarding");
  }
  return { ...context, user: { id: user.id, email: user.email } };
}

export async function requireTenantAdmin(): Promise<TenantContext> {
  const context = await requireTenantContext();
  if (!context.isAdmin) {
    redirect("/dashboard?notif=Anda+tidak+memiliki+akses+untuk+halaman+itu.&kind=error");
  }
  return context;
}

export function assertTenantWritable(context: TenantContext): void {
  if (!context.access.canWrite) {
    throw new Error(context.access.message);
  }
}

export async function requireWritableTenant(): Promise<TenantContext> {
  const context = await requireTenantContext();
  assertTenantWritable(context);
  return context;
}

export async function requireWritableTenantAdmin(): Promise<TenantContext> {
  const context = await requireTenantAdmin();
  assertTenantWritable(context);
  return context;
}

export type QuotaKind = "product" | "branch" | "cashier";

export async function assertQuota(context: TenantContext, kind: QuotaKind): Promise<void> {
  const plan = context.plan;
  if (!plan) return;
  const supabase = await createServerSupabase();

  if (kind === "product" && plan.max_products !== null) {
    const { count } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id);
    if ((count ?? 0) >= plan.max_products) {
      throw new Error(`Batas ${plan.max_products} produk untuk paket ${plan.name} telah tercapai.`);
    }
  }
  if (kind === "branch" && plan.max_branches !== null) {
    const { count } = await supabase
      .from("branches")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id);
    if ((count ?? 0) >= plan.max_branches) {
      throw new Error(`Batas ${plan.max_branches} cabang untuk paket ${plan.name} telah tercapai.`);
    }
  }
  if (kind === "cashier" && plan.max_cashiers !== null) {
    const { count } = await supabase
      .from("tenant_memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id)
      .eq("role", "cashier")
      .eq("is_active", true);
    if ((count ?? 0) >= plan.max_cashiers) {
      throw new Error(`Batas ${plan.max_cashiers} akun kasir untuk paket ${plan.name} telah tercapai.`);
    }
  }
}
