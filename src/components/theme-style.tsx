import { CURATED_GOOGLE_FONTS } from "@/lib/config";
import { getAssetUrl, normalizeFontFamily } from "@/lib/storage";
import type { StoreCustomization } from "@/lib/types";

const HEX = /^#[0-9a-fA-F]{6}$/;

export function ThemeStyle({ customization }: { customization: StoreCustomization | null }) {
  const primary = customization?.primary_color && HEX.test(customization.primary_color)
    ? customization.primary_color
    : "#0B1F44";
  const accent = customization?.accent_color && HEX.test(customization.accent_color)
    ? customization.accent_color
    : "#2563EB";

  let fontStack =
    '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  let googleFamily: string | null = null;
  let customFontUrl: string | null = null;
  let customFamily: string | null = null;

  if (customization?.font_mode === "google" && customization.font_family) {
    const curated = CURATED_GOOGLE_FONTS.find((font) => font.family === customization.font_family);
    if (curated) {
      fontStack = curated.stack;
      googleFamily = curated.family;
    }
  }

  if (customization?.font_mode === "custom" && customization.font_path) {
    customFamily = normalizeFontFamily(customization.font_family) || "Omzetara Custom";
    customFontUrl = getAssetUrl(customization.font_path);
    if (customFontUrl) {
      fontStack = `"${customFamily}", ui-sans-serif, system-ui, sans-serif`;
    }
  }

  const css = `
    :root { --store-primary: ${primary}; --store-accent: ${accent}; --store-font: ${fontStack}; }
    ${
      customFontUrl && customFamily
        ? `@font-face { font-family: "${customFamily}"; src: url("${customFontUrl}"); font-display: swap; }`
        : ""
    }
  `;

  return (
    <>
      {googleFamily ? (
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(
            googleFamily,
          )}:wght@400;500;600;700&display=swap`}
        />
      ) : null}
      <style dangerouslySetInnerHTML={{ __html: css }} />
    </>
  );
}
