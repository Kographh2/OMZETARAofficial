import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StorefrontBrandMark } from "@/components/storefront-brand";
import { resolveStorefrontBrand } from "@/lib/storefront-brand";

function renderBrand(input: { tenantName: string; planCode: string | null; logoUrl: string | null }): string {
  const brand = resolveStorefrontBrand(input);
  return renderToStaticMarkup(createElement(StorefrontBrandMark, { brand }));
}

describe("StorefrontBrandMark", () => {
  it("Starter menampilkan logo Omzetara", () => {
    const html = renderBrand({ tenantName: "Kopi Senja", planCode: "starter", logoUrl: null });

    expect(html).toContain("OMZETARA");
    expect(html).toContain("/brand/omzetara-mark.svg");
    expect(html).not.toContain("Kopi Senja");
  });

  it("Growth tanpa logo menampilkan nama brand, bukan logo Omzetara", () => {
    const html = renderBrand({ tenantName: "Kopi Senja", planCode: "growth", logoUrl: null });

    expect(html).toContain("Kopi Senja");
    expect(html).toContain("KO");
    expect(html).not.toContain("omzetara-mark");
    expect(html).not.toContain("OMZETARA");
  });

  it("Growth dengan logo menampilkan logo tenant", () => {
    const html = renderBrand({
      tenantName: "Kopi Senja",
      planCode: "business",
      logoUrl: "https://example.com/logo.png",
    });

    expect(html).toContain("https://example.com/logo.png");
    expect(html).toContain("Logo Kopi Senja");
    expect(html).not.toContain("omzetara-mark");
  });

  it("Enterprise tanpa logo menampilkan fallback nama", () => {
    const html = renderBrand({ tenantName: "Toko Makmur", planCode: "enterprise", logoUrl: null });

    expect(html).toContain("Toko Makmur");
    expect(html).toContain("TO");
    expect(html).not.toContain("omzetara-mark");
  });
});