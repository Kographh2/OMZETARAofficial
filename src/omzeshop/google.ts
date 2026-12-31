import "server-only";
import { loginOrigin, storeOrigin } from "@/lib/auth-origin";
export function shopBase(host: string | null) {
  if (loginOrigin(host) === storeOrigin) return storeOrigin;
  if (process.env.NODE_ENV !== "production" && host === "localhost:3000")
    return "http://localhost:3000/omzeshop";
  return null;
}
