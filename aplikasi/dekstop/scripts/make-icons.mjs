import deflate from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "src-tauri/icons");
mkdirSync(outDir, { recursive: true });

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function png(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflate.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const navy = [20, 46, 80, 255];
  const blue = [49, 107, 255, 255];
  const white = [255, 255, 255, 255];
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    pixels[i] = color[0];
    pixels[i + 1] = color[1];
    pixels[i + 2] = color[2];
    pixels[i + 3] = color[3];
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const radius = size * 0.22;
      if (cx < radius || cy < radius || cx > size - radius || cy > size - radius) {
        const dx = Math.max(radius - cx, 0, cx - (size - radius));
        const dy = Math.max(radius - cy, 0, cy - (size - radius));
        if (dx * dx + dy * dy > radius * radius) continue;
      }
      set(x, y, navy);
    }
  }

  const cx = size / 2;
  const cy = size / 2;
  const outer = size * 0.28;
  const inner = size * 0.185;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= outer && d >= inner) set(x, y, white);
    }
  }

  // Blue slash through the O, clipped to the ring.
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= outer && d >= inner) {
        const along = (x + 0.5 - cx) * 0.82 + (y + 0.5 - cy) * 0.57;
        if (along > size * 0.12 && Math.abs(y + 0.5 - (cy - 0.55 * size)) < size * 0.055) {
          set(x, y, blue);
        }
      }
    }
  }

  // Small baseline accent.
  for (let x = Math.floor(size * 0.3); x <= Math.ceil(size * 0.7); x += 1) {
    set(x, Math.floor(size * 0.8), blue);
  }

  return png(size, size, pixels);
}

function ico(png256) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const dir = Buffer.alloc(16);
  dir.writeUInt8(32, 0);
  dir.writeUInt8(32, 1);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(32, 4);
  dir.writeUInt32LE(png256.length, 8);
  dir.writeUInt32LE(22, 12);
  return Buffer.concat([header, dir, png256]);
}

writeFileSync(resolve(outDir, "32x32.png"), draw(32));
writeFileSync(resolve(outDir, "128x128.png"), draw(128));
writeFileSync(resolve(outDir, "128x128@2x.png"), draw(256));
writeFileSync(resolve(outDir, "icon.png"), draw(512));
writeFileSync(resolve(outDir, "icon.ico"), ico(draw(256)));

console.log("icons generated");