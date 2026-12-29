import { it, expect } from "vitest";
import sharp from "sharp";
import jsQR from "jsqr";
import { brandedQr } from "../../src/lib/branded-qr";
it.each([
  [120, 260],
  [280, 280],
  [460, 320],
  [650, 480],
])("QR %i byte terbaca pada %i px", async (length, size) => {
  const content =
    "000201010212" + "ID.OMZ.TEST-1234567890".repeat(45).slice(0, length - 12);
  const url = await brandedQr(content);
  const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
  expect(svg).toContain("omz-mark-circle");
  const pixels = await sharp(Buffer.from(svg))
    .resize(size, size)
    .ensureAlpha()
    .raw()
    .toBuffer();
  expect(jsQR(new Uint8ClampedArray(pixels), size, size)?.data).toEqual(
    content,
  );
});
