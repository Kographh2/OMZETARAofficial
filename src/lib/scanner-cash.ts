export function extractCashToken(payload: string): string | null {
  const value = payload.trim();
  if (!value) return null;

  try {
    const url = new URL(value, "https://scanner.local");
    const token = url.searchParams.get("cashToken");
    if (token) return token;
  } catch {
    // Fall through to a raw token.
  }

  if (/^[A-Za-z0-9_-]{20,}$/.test(value)) return value;
  return null;
}