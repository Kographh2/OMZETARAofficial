import {
  flowCookie,
  flowOptions,
  loginOrigin,
  storeOrigin,
} from "@/lib/auth-origin";
import { getPlatformAdmin } from "@/lib/auth";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";

function safeNext(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\r\n\t]/.test(value)
  )
    return "/dashboard";
  return value;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = loginOrigin(request.headers.get("host")) ?? url.origin;
  if (origin === storeOrigin)
    return (await import("@/app/omzeshop/auth/callback/route")).GET(request);
  if (
    !rateLimit(
      requestKeyFromHeaders(request.headers, "pos:callback"),
      15,
      60000,
    ).ok
  )
    return new Response(null, { status: 429 });
  function back(path: string) {
    const response = NextResponse.redirect(new URL(path, origin), 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.delete("pos-google");
    if (origin.startsWith("https://"))
      response.cookies.set(flowCookie, "", { ...flowOptions, maxAge: 0 });
    return response;
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(
      new URL("/login?notif=Supabase+belum+dikonfigurasi.", url.origin),
    );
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
        type: type as
          "signup" | "invite" | "recovery" | "email_change" | "email",
      });
      if (error) throw error;
      if (type === "invite" || type === "recovery") {
        return NextResponse.redirect(
          new URL(
            "/auth/set-password?notif=Buat+kata+sandi+akun+Anda.&kind=info",
            url.origin,
          ),
        );
      }
      return NextResponse.redirect(new URL(next, url.origin));
    }

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user) throw Error();
      if (
        request.cookies.get("pos-google")?.value === "1" &&
        !url.searchParams.has("next")
      ) {
        if (await getPlatformAdmin(data.user.id)) return back("/super-admin");
        const member = await supabase
          .from("tenant_memberships")
          .select("id")
          .eq("user_id", data.user.id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();
        if (member.error) throw Error();
        return back(member.data ? "/dashboard" : "/onboarding");
      }
      return back(next);
    }
  } catch {
    return back(
      "/login?notif=Tautan+autentikasi+tidak+valid+atau+kedaluwarsa.&kind=error",
    );
  }
  return back(
    "/login?notif=Login+dibatalkan+atau+tautan+tidak+lengkap.&kind=error",
  );
}
