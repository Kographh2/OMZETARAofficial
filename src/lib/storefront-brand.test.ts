import { describe, expect, it } from "vitest";
import { brandInitials, resolveStorefrontBrand } from "./storefront-brand";

describe("resolveStorefrontBrand", () => {
  it("menampilkan logo Omzetara untuk paket Starter", () => {
    const brand = resolveStorefrontBrand({
      tenantName: "Kopi Senja",
      planCode: "starter",
      logoUrl: null,
    });

    expect(brand.isStarter).toBe(true);
    expect(brand.showPlatformLogo).toBe(true);
  });

  it.each(["growth", "business", "enterprise"])(
    "%s tidak menampilkan logo Omzetara",
    (planCode) => {
      const brand = resolveStorefrontBrand({
        tenantName: "Kopi Senja",
        planCode,
        logoUrl: null,
      });

      expect(brand.isStarter).toBe(false);
      expect(brand.showPlatformLogo).toBe(false);
      // Fallback harus nama brand, bukan logo platform.
      expect(brand.brandName).toBe("Kopi Senja");
      expect(brand.logoUrl).toBeNull();
    },
  );

  it("memakai logo tenant bila sudah dikonfigurasi", () => {
    const brand = resolveStorefrontBrand({
      tenantName: "Kopi Senja",
      planCode: "growth",
      logoUrl: "https://example.com/logo.png",
    });

    expect(brand.showPlatformLogo).toBe(false);
    expect(brand.logoUrl).toBe("https://example.com/logo.png");
  });

  it("menampilkan branding tenant ketika plan tidak ditemukan", () => {
    const brand = resolveStorefrontBrand({
      tenantName: "Kopi Senja",
      planCode: null,
      logoUrl: null,
    });

    expect(brand.showPlatformLogo).toBe(false);
    expect(brand.brandName).toBe("Kopi Senja");
  });
});

describe("brandInitials", () => {
  it("mengambil dua karakter awal dan menormalkan", () => {
    expect(brandInitials("kopi senja")).toBe("KO");
    expect(brandInitials("  ")).toBe("T");
  });
});