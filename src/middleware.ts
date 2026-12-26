import { NextResponse, type NextRequest } from "next/server";
import { applyHostRouting, updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/downloads/")) return NextResponse.next();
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
