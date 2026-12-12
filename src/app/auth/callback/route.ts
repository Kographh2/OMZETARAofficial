import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/login?notif=Supabase+belum+dikonfigurasi.", url.origin));
  }

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = safeNext(url.searchParams.get("next"));

  try {
    const supabase = await createServerSupabase();
    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as "signup" | "invite" | "recovery" | "email_change" | "email",
      });
      if (error) throw error;
      if (type === "invite" || type === "recovery") {
        return NextResponse.redirect(
          new URL("/auth/set-password?notif=Buat+kata+sandi+akun+Anda.&kind=info", url.origin),
        );
      }
      return NextResponse.redirect(new URL(next, url.origin));
    }

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      return NextResponse.redirect(new URL(next, url.origin));
    }
  } catch (error) {
    console.error("[auth/callback] gagal:", error instanceof Error ? error.message : "unknown");
    return NextResponse.redirect(
      new URL("/login?notif=Tautan+autentikasi+tidak+valid+atau+kedaluwarsa.&kind=error", url.origin),
    );
  }

  return NextResponse.redirect(
    new URL("/login?notif=Tautan+autentikasi+tidak+lengkap.&kind=error", url.origin),
  );
}
