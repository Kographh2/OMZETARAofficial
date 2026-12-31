import { flowCookie, flowOptions } from "@/lib/auth-origin";
import { NextRequest, NextResponse } from "next/server";
import { shopBase } from "@/omzeshop/google";
import { shopAuth } from "@/omzeshop/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
export async function POST(req: NextRequest) {
  const base = shopBase(req.headers.get("host"));
  if (!base || req.headers.get("origin") !== new URL(base).origin)
    return new Response(
      "Gunakan store.omzetara.biz.id untuk masuk dengan Google.",
      { status: 403 },
    );
  const fail = () => NextResponse.json({ error: true }, { status: 400 });
  if (
    !rateLimit(requestKeyFromHeaders(req.headers, "shop:google"), 6, 60000).ok
  )
    return fail();
  try {
    const auth = await shopAuth();
    const { data, error } = await auth.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: base + "/auth/callback",
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error || !data.url) return fail();
    const res = NextResponse.json(
      { url: data.url },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.cookies.set(
      "os-next",
      req.nextUrl.searchParams.get("next") === "keranjang"
        ? "keranjang"
        : "akun",
      {
        httpOnly: true,
        secure: base.startsWith("https"),
        sameSite: "lax",
        maxAge: 600,
        path: "/",
      },
    );
    if (base.startsWith("https:"))
      res.cookies.set(flowCookie, new URL(base).hostname, flowOptions);
    return res;
  } catch {
    return fail();
  }
}
