import { NextRequest, NextResponse } from "next/server";
import {
  loginOrigin,
  storeOrigin,
  flowCookie,
  flowOptions,
} from "@/lib/auth-origin";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const origin = loginOrigin(req.headers.get("host"));
  if (!origin || origin === storeOrigin || origin !== req.headers.get("origin"))
    return new Response(null, { status: 403 });
  if (!rateLimit(requestKeyFromHeaders(req.headers, "pos-google"), 6, 60000).ok)
    return new Response(null, { status: 429 });
  try {
    const auth = await createServerSupabase();
    const { data, error } = await auth.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: origin + "/auth/callback",
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (!error && data.url) {
      const res = NextResponse.json(
        { url: data.url },
        { headers: { "Cache-Control": "no-store" } },
      );
      if (origin.startsWith("https://"))
        res.cookies.set(flowCookie, new URL(origin).hostname, flowOptions);
      res.cookies.set("pos-google", "1", {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: origin.startsWith("https:"),
        maxAge: 600,
      });
      return res;
    }
  } catch {
    /* Keep provider details private. */
  }
  return new Response(null, { status: 503 });
}
