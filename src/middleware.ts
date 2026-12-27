import { NextResponse, type NextRequest } from "next/server";
import { applyHostRouting, updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (["/robots.txt", "/sitemap.xml", "/llms.txt"].includes(path)) return NextResponse.next();
  if (path.startsWith("/downloads/")) return NextResponse.next();
  const routed = applyHostRouting(request);
  if (routed) return routed;

  const response = await updateSession(request);
  response.headers.set("X-Request-Id", crypto.randomUUID());
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|icons/|v1(?:/|$)|health(?:/|$)|\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|otf)$).*)",
  ],
};
