import "server-only";
export function shopBase(host: string | null) {
  if (host === "store.omzetara.biz.id") return "https://store.omzetara.biz.id";
  if (process.env.NODE_ENV !== "production" && host === "localhost:3000")
    return "http://localhost:3000/omzeshop";
  return null;
}
