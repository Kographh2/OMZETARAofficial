import { flowCookie, flowOptions } from "@/lib/auth-origin";
import { NextRequest, NextResponse } from "next/server";
import { shopBase } from "@/omzeshop/google";
import { shopAuth } from "@/omzeshop/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
export async function GET(req: NextRequest) {
  const base = shopBase(req.headers.get("host"));
  if (!base) return new Response("Domain tidak tersedia", { status: 403 });
  const back = (path: string) => {
    const r = NextResponse.redirect(base + "/" + path, 303);
    r.headers.set("Cache-Control", "no-store");
    r.headers.set("Referrer-Policy", "no-referrer");
    r.cookies.delete("os-next");
    if (base.startsWith("https:"))
      r.cookies.set(flowCookie, "", { ...flowOptions, maxAge: 0 });
    return r;
  };
  const code = req.nextUrl.searchParams.get("code");
  if (
    !code ||
    code.length > 2048 ||
    !rateLimit(requestKeyFromHeaders(req.headers, "shop:callback"), 12, 60000)
      .ok
  )
    return back("masuk?google=error");
  const auth = await shopAuth();
  const { data, error } = await auth.auth
    .exchangeCodeForSession(code)
    .catch(() => ({ data: { user: null }, error: true }));
  if (error || !data.user) return back("masuk?google=error");
  try {
    if (data.user.email_confirmed_at && data.user.email) {
      const joined = await createAdminClient().rpc("shop_run_v1", {
        a: data.user.id,
        op: "join",
        p: {},
      });
      if (!joined.error)
        return back(
          req.cookies.get("os-next")?.value === "password"
            ? "pengaturan?password=1"
            : req.cookies.get("os-next")?.value === "keranjang"
              ? "keranjang"
              : "akun",
        );
    }
  } catch {
    /* Reject session when membership cannot be verified. */
  }
  await auth.auth.signOut({ scope: "local" });
  return back("masuk?google=error");
}
