"use server";

import {loginOrigin} from "@/lib/auth-origin";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { firstIssue, loginSchema, registerSchema } from "@/lib/validation";
import { getPlatformAdmin } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/config";
import { requestKeyFromHeaders, rateLimit } from "@/lib/rate-limit";
import { createServerSupabase } from "@/lib/supabase/server";

function redirectWith(path: string, message: string, kind: "ok" | "error" = "error"): never {
  redirect(`${path}?notif=${encodeURIComponent(message)}&kind=${kind}`);
}

function safeNextPath(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n\t]/.test(value)) return null;
  return value;
}

export async function signInAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirectWith("/login", "Supabase belum dikonfigurasi. Isi kredensial project terlebih dahulu.");
  }

  const requestHeaders = await headers();
  const ipLimit = rateLimit(requestKeyFromHeaders(requestHeaders, "login-ip"), 30, 15 * 60_000);
  if (!ipLimit.ok) {
    redirectWith("/login", `Terlalu banyak percobaan. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.`);
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirectWith("/login", firstIssue(parsed.error));
  }

  const emailLimit = rateLimit(`login-email:${parsed.data.email}`, 10, 15 * 60_000);
  if (!emailLimit.ok) {
    redirectWith("/login", "Percobaan masuk terlalu sering. Tunggu beberapa menit.");
  }

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    redirectWith("/login", "Email atau kata sandi tidak sesuai.");
  }

  const admin = await getPlatformAdmin(data.user.id);
  if (admin) {
    redirect(safeNextPath(formData.get("next")) ?? "/super-admin");
  }

  const { data: membership } = await supabase
    .from("tenant_memberships")
    .select("id")
    .eq("user_id", data.user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  revalidatePath("/", "layout");
  redirect(membership ? "/dashboard" : "/onboarding");
}

export async function signUpAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirectWith("/daftar", "Supabase belum dikonfigurasi. Isi kredensial project terlebih dahulu.");
  }

  const requestHeaders = await headers();
  const limit = rateLimit(requestKeyFromHeaders(requestHeaders, "register-ip"), 10, 60 * 60_000);
  if (!limit.ok) {
    redirectWith("/daftar", `Terlalu banyak pendaftaran. Coba lagi dalam ${limit.retryAfterSeconds} detik.`);
  }

  const parsed = registerSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    redirectWith("/daftar", firstIssue(parsed.error));
  }

  const supabase = await createServerSupabase();
  const appUrl = loginOrigin(requestHeaders.get("host"))??(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=/onboarding`,
      data: { display_name: parsed.data.displayName },
    },
  });

  if (error) {
    const message =
      error.message.toLowerCase().includes("already registered")
        ? "Email ini sudah terdaftar. Silakan masuk."
        : "Pendaftaran gagal. Periksa data dan coba lagi.";
    redirectWith("/daftar", message);
  }

  if (!data.session) {
    redirectWith(
      "/login",
      "Akun dibuat. Periksa email untuk konfirmasi, lalu masuk. Jika email tidak datang, hubungi dukungan; pengiriman email bergantung konfigurasi SMTP Supabase.",
      "ok",
    );
  }

  revalidatePath("/", "layout");
  redirect("/onboarding");
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabase();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
