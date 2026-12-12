import "server-only";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";
import type { PlatformAdmin } from "@/lib/types";

export async function getSessionUser(): Promise<User | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function getPlatformAdmin(userId?: string): Promise<PlatformAdmin | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createServerSupabase();
  let id = userId;
  if (!id) {
    const { data } = await supabase.auth.getUser();
    id = data.user?.id;
  }
  if (!id) return null;
  const { data } = await supabase
    .from("platform_admins")
    .select("user_id, role, created_at")
    .eq("user_id", id)
    .maybeSingle();
  return (data as PlatformAdmin | null) ?? null;
}

export interface SuperAdminSession {
  user: User;
  mfaEnabled: boolean;
}

export async function requireSuperAdmin(options?: { requireMfa?: boolean }): Promise<SuperAdminSession> {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const admin = await getPlatformAdmin(user.id);
  if (!admin) {
    redirect("/dashboard");
  }

  const { data: factorsData } = await supabase.auth.mfa.listFactors();
  const verifiedFactors =
    factorsData?.all?.filter(
      (factor) => factor.factor_type === "totp" && factor.status === "verified",
    ) ?? [];

  if (options?.requireMfa !== false) {
    if (verifiedFactors.length === 0) {
      redirect("/super-admin/security?setup=1");
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== "aal2") {
      redirect("/super-admin/security");
    }
  }

  return { user, mfaEnabled: verifiedFactors.length > 0 };
}

export async function signOutEverywhere(): Promise<void> {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
}
