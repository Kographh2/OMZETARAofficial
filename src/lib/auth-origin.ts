// Only fixed first-party origins. The marker contains no session, code or verifier.
export const storeOrigin = "https://store.omzetara.biz.id";
export const loginHosts = [
  "omzetara.biz.id",
  "www.omzetara.biz.id",
  "pos.omzetara.biz.id",
  "product.omzetara.biz.id",
  "store.omzetara.biz.id",
];
export function loginOrigin(host: string | null) {
  const name = host?.toLowerCase().replace(/:443$/, "");
  if (name && loginHosts.includes(name)) return "https://" + name;
  if (process.env.NODE_ENV !== "production" && name === "localhost:3000")
    return "http://localhost:3000";
  return null;
}
export const flowCookie = "__Secure-omzetara-login-target";
export const flowOptions = {
  httpOnly: true,
  secure: true,
  domain: "omzetara.biz.id",
  path: "/",
  sameSite: "lax" as const,
  maxAge: 600,
};
export function recoveryTarget(
  host: string | null,
  path: string,
  params: URLSearchParams,
  marker: string | undefined,
) {
  const current = loginOrigin(host);
  if (
    !current ||
    !current.startsWith("https://") ||
    !marker ||
    !loginHosts.includes(marker) ||
    !["/", "/auth/callback", "/dashboard", "/login"].includes(path)
  )
    return null;
  const code = params.get("code");
  if (
    !code ||
    code.length > 2048 ||
    params.has("next") ||
    params.has("token_hash") ||
    params.has("type")
  )
    return null;
  const target = "https://" + marker;
  if (path === "/auth/callback" && current === target) return null;
  const url = new URL("/auth/callback", target);
  url.searchParams.set("code", code);
  return url;
}
