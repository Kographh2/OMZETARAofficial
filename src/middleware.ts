import { NextResponse, type NextRequest } from "next/server";
import { applyHostRouting, updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (["/robots.txt", "/sitemap.xml", "/llms.txt"].includes(path))
    return NextResponse.next();
  if (path.startsWith("/downloads/") || path.startsWith("/events/")) return NextResponse.next();
  const response = await updateSession(request);
  if (response.status !== 503) {
    const routed = applyHostRouting(request);
    if (routed) {
      for (const cookie of response.cookies.getAll())
        routed.cookies.set(cookie);
      return routed;
    }
  }
  response.headers.set("X-Request-Id", crypto.randomUUID());
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|icons/|pay/|v1(?:/|$)|health(?:/|$)|\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|otf)$).*)",
  ],
};
