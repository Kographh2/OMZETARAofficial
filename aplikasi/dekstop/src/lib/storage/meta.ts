export interface SessionMeta {
  tenantId: string;
  branchId: string | null;
  email: string | null;
}

const STORAGE_KEY = "omzetara.desktop.meta.v1";

export function loadMeta(): SessionMeta | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionMeta>;
    if (!parsed.tenantId) return null;
    return {
      tenantId: parsed.tenantId,
      branchId: parsed.branchId ?? null,
      email: parsed.email ?? null,
    };
  } catch {
    return null;
  }
}

export function saveMeta(meta: SessionMeta): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Non-sensitive preference; failing to persist must not block the cashier.
  }
}

export function clearMeta(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}