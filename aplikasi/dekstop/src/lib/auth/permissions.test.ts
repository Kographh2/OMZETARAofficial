import { describe, expect, it } from "vitest";
import { chooseCashierAccess, isCashierAccess } from "./permissions";
import type { AccessEntry } from "../../types/api";

const cashier: AccessEntry = {
  id: "t1",
  name: "Toko Satu",
  slug: "toko-satu",
  status: "active",
  role: "cashier",
  permissions: ["products:read", "orders:write", "orders:read"],
};

const admin: AccessEntry = {
  id: "t2",
  name: "Toko Dua",
  slug: "toko-dua",
  status: "active",
  role: "tenant_admin",
  permissions: ["products:read", "orders:write", "tenants:read"],
};

describe("cashier access", () => {
  it("accepts cashier entries with POS permissions", () => {
    expect(isCashierAccess(cashier)).toBe(true);
    expect(chooseCashierAccess([cashier, admin])).toEqual([cashier]);
  });

  it("rejects users without cashier or POS permissions", () => {
    expect(() => chooseCashierAccess([admin])).toThrowError(/bukan kasir/);
    expect(() => chooseCashierAccess([])).toThrowError(/bukan kasir/);
  });
});