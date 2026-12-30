import { blocked, isWebPage, readMaintenance } from "@/lib/maintenance";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseConfig, getRootDomain } from "@/lib/config";

export async function updateSession(
  request: NextRequest,
): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const config = getPublicSupabaseConfig();
  if (config) {
    try {
      const shopSession=isShopHost(request.headers.get("host"))||/^\/omzeshop(?:\/|$)/.test(request.nextUrl.pathname)
      const supabase = createServerClient(config.url, config.anonKey, {
        ...(shopSession?{cookieOptions:{name:"omzeshop-beta",path:"/",httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax" as const}}:{}),
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(
            cookiesToSet: {
              name: string;
              value: string;
              options: CookieOptions;
            }[],
          ) {
            for (const { name, value } of cookiesToSet) {
              request.cookies.set(name, value);
            }
            response = NextResponse.next({ request });
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
          },
        },
      });
      await supabase.auth.getUser();
      if (
        isWebPage(request.nextUrl.pathname) &&
        blocked(await readMaintenance(supabase))
      ) {
        const url = request.nextUrl.clone();
        url.pathname = "/maintenance";
        url.search = "";
        const headers = {
          "Cache-Control": "private, no-store",
          "Retry-After": "60",
        };
        const maintenance =
          !request.nextUrl.pathname.startsWith("/api/") &&
          ["GET", "HEAD"].includes(request.method)
            ? NextResponse.rewrite(url, { status: 503, headers })
            : NextResponse.json(
                { error: "Layanan web sedang dalam pemeliharaan." },
                { status: 503, headers },
              );
        for (const cookie of response.cookies.getAll())
          maintenance.cookies.set(cookie);
        return maintenance;
      }
    } catch {
      // A temporary auth outage must not take down public pages.
    }
  }

  return response;
}

export function applyHostRouting(request: NextRequest): NextResponse | null {
  if (isShopHost(request.headers.get("host"))) {
    const url=request.nextUrl.clone()
    if (/^\/(?:_next|brand|icons|api|omzeshop|maintenance|status)(?:\/|$)/.test(url.pathname)||/\.[\w]+$/.test(url.pathname)) return null
    url.pathname="/omzeshop"+(url.pathname==="/"?"":url.pathname)
    const forwarded=new Headers(request.headers)
    forwarded.set("x-omzeshop-surface","store")
    const shopResponse=NextResponse.rewrite(url,{request:{headers:forwarded}})
    if(request.nextUrl.pathname==="/kurir")shopResponse.headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=(self), payment=(), usb=()")
    return shopResponse
  }
  const rootDomain = getRootDomain();
  if (!rootDomain) return null;

  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (
    !host ||
    !host.endsWith(rootDomain) ||
    host === rootDomain ||
    host === `www.${rootDomain}`
  ) {
    return null;
  }

  const pathname = request.nextUrl.pathname;
  if (
    pathname === "/maintenance" ||
    pathname === "/status" ||
    pathname === "/login" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/brand") ||
    pathname.startsWith("/icons") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/scanner-manifest.webmanifest" ||
    pathname === "/scanner-sw.js"
  ) {
    return null;
  }

  if (host === `scanner.${rootDomain}`) {
    if (pathname.startsWith("/scanner") || pathname.startsWith("/display"))
      return null;
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/scanner" : `/scanner${pathname}`;
    return NextResponse.rewrite(url);
  }

  if (host === `pos.${rootDomain}`) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
    return null;
  }

  if (host === `product.${rootDomain}`) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/pricing";
      return NextResponse.rewrite(url);
    }
    return null;
  }

  return null;
}

export function isShopHost(host:string|null){
  return (host||"").split(":")[0].toLowerCase()==="store.omzetara.biz.id"
}
