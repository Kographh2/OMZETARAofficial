import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const iconSvg = path.join(root, "public/brand/omzetara-app-icon.svg");
const markSvg = path.join(root, "public/brand/omzetara-mark.svg");
const ogSvg = path.join(root, "public/brand/omzetara-og.svg");
const iconDir = path.join(root, "public/icons");

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function png(source, size, destination, background) {
  let pipeline = sharp(source, { density: 320 }).resize(size, size, { fit: "cover" });
  if (background) pipeline = pipeline.flatten({ background });
  await pipeline.png({ compressionLevel: 9 }).toFile(destination);
  return destination;
}

function icoImage(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);
  let offset = 6 + count * 16;
  const entries = pngBuffers.map((buffer, index) => {
    const size = sizes[index];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buffer.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pngBuffers]);
}

await ensureDir(iconDir);
await ensureDir(path.join(root, "src/app"));

const sizes = [192, 512];
for (const size of sizes) {
  await png(iconSvg, size, path.join(iconDir, `icon-${size}.png`));
}
await png(iconSvg, 180, path.join(iconDir, "apple-touch-icon.png"));
await png(iconSvg, 512, path.join(iconDir, "icon-maskable-512.png"));

// Email clients block SVG. Keep a transparent PNG of the supplied mark for
// Supabase Auth templates in /Authentication-template.
await png(markSvg, 256, path.join(root, "public/brand/omzetara-mark.png"));

const icoSizes = [16, 32, 48, 64, 128, 256];
const icoBuffers = [];
for (const size of icoSizes) {
  icoBuffers.push(
    await sharp(iconSvg, { density: 320 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer(),
  );
}
const favicon = icoImage(icoBuffers, icoSizes);
await fs.writeFile(path.join(root, "src/app/favicon.ico"), favicon);
await fs.writeFile(path.join(root, "public/favicon.ico"), favicon);

await sharp(ogSvg, { density: 160 })
  .resize(1200, 630)
  .png({ compressionLevel: 9 })
  .toFile(path.join(root, "public/brand/omzetara-og.png"));

console.log("Brand assets generated.");
