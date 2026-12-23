import { ApiError } from "../api/client";
import type { AccessEntry } from "../../types/api";

export function isCashierAccess(entry: AccessEntry): boolean {
  return (
    entry.role === "cashier" &&
    entry.permissions.includes("products:read") &&
    entry.permissions.includes("orders:write")
  );
}

export function chooseCashierAccess(access: AccessEntry[]): AccessEntry[] {
  const cashiers = access.filter(isCashierAccess);
  if (cashiers.length === 0) {
    throw new ApiError(
      "FORBIDDEN",
      "Akun ini bukan kasir atau tidak memiliki akses POS. Aplikasi desktop hanya untuk kasir.",
      403,
    );
  }
  return cashiers;
}

export function hasPermission(entry: AccessEntry, permission: string): boolean {
  return entry.permissions.includes(permission);
}