export interface OrderStatusLink {
  slug: string;
  token: string;
}

export function parseOrderStatusLink(payload: string): OrderStatusLink | null {
  const raw = payload.trim();
  if (!raw || raw.length > 2048) return null;
  let pathname: string;
  try {
    pathname = new URL(raw, "https://omzetara.local").pathname;
  } catch {
    return null;
  }
  const match = pathname.match(/^\/order\/([a-z0-9][a-z0-9-]{0,79})\/status\/([A-Za-z0-9_-]{8,200})\/?$/);
  if (!match) return null;
  return { slug: match[1], token: match[2] };
}

export function orderStatusPath(slug: string, token: string): string {
  return `/order/${encodeURIComponent(slug)}/status/${encodeURIComponent(token)}`;
}
