import "server-only";
import { STORAGE_BUCKET, getPublicSupabaseConfig } from "@/lib/config";

export function getAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return null;
  const config = getPublicSupabaseConfig();
  if (!config) return null;
  const clean = path.replace(/^\/+/, "");
  return `${config.url.replace(/\/$/, "")}/storage/v1/object/public/${STORAGE_BUCKET}/${clean}`;
}

export interface UploadValidation {
  maxBytes: number;
  allowedMime: readonly string[];
  allowedExtensions: readonly string[];
  kind: "image" | "font";
}

export const UPLOAD_RULES = {
  logo: {
    maxBytes: Number(process.env.MAX_LOGO_UPLOAD_MB || 5) * 1024 * 1024,
    allowedMime: ["image/png", "image/jpeg", "image/webp"],
    allowedExtensions: ["png", "jpg", "jpeg", "webp"],
    kind: "image",
  },
  banner: {
    maxBytes: Number(process.env.MAX_BANNER_UPLOAD_MB || 8) * 1024 * 1024,
    allowedMime: ["image/png", "image/jpeg", "image/webp"],
    allowedExtensions: ["png", "jpg", "jpeg", "webp"],
    kind: "image",
  },
  product: {
    maxBytes: Number(process.env.MAX_PRODUCT_IMAGE_MB || 8) * 1024 * 1024,
    allowedMime: ["image/png", "image/jpeg", "image/webp"],
    allowedExtensions: ["png", "jpg", "jpeg", "webp"],
    kind: "image",
  },
  font: {
    maxBytes: Number(process.env.MAX_FONT_UPLOAD_MB || 10) * 1024 * 1024,
    allowedMime: [
      "font/ttf",
      "font/otf",
      "application/x-font-ttf",
      "application/x-font-opentype",
      "application/octet-stream",
    ],
    allowedExtensions: ["ttf", "otf"],
    kind: "font",
  },
} satisfies Record<string, UploadValidation>;

const IMAGE_SIGNATURES: { mime: string; bytes: number[]; offset?: number }[] = [
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46], offset: 0 },
];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

export function validateUploadFile(
  file: File,
  rule: (typeof UPLOAD_RULES)[keyof typeof UPLOAD_RULES],
): { ok: true; extension: string } | { ok: false; error: string } {
  if (file.size <= 0) return { ok: false, error: "Berkas kosong." };
  if (file.size > rule.maxBytes) {
    return {
      ok: false,
      error: `Ukuran berkas melebihi batas ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`,
    };
  }
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!rule.allowedExtensions.includes(extension)) {
    return { ok: false, error: `Format .${extension || "?"} tidak diizinkan.` };
  }
  if (!rule.allowedMime.includes(file.type)) {
    return { ok: false, error: `Tipe berkas ${file.type || "tidak dikenal"} tidak diizinkan.` };
  }
  return { ok: true, extension };
}

export async function validateFileSignature(
  file: File,
  rule: (typeof UPLOAD_RULES)[keyof typeof UPLOAD_RULES],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());

  if (rule.kind === "image") {
    const isPng = startsWith(header, IMAGE_SIGNATURES[0].bytes);
    const isJpeg = startsWith(header, IMAGE_SIGNATURES[1].bytes);
    const isWebp =
      startsWith(header, [0x52, 0x49, 0x46, 0x46]) &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50;
    if (!isPng && !isJpeg && !isWebp) {
      return { ok: false, error: "Isi berkas bukan gambar PNG, JPEG, atau WebP yang valid." };
    }
    return { ok: true };
  }

  const isTtf =
    startsWith(header, [0x00, 0x01, 0x00, 0x00]) ||
    startsWith(header, [0x74, 0x72, 0x75, 0x65]) ||
    startsWith(header, [0x74, 0x74, 0x63, 0x66]);
  const isOtf = startsWith(header, [0x4f, 0x54, 0x54, 0x4f]);
  if (!isTtf && !isOtf) {
    return { ok: false, error: "Isi berkas bukan font TTF/OTF yang valid." };
  }
  return { ok: true };
}

export function normalizeFontFamily(input: string | null | undefined): string | null {
  if (!input) return null;
  const clean = input.replace(/["'{}<>;\\]/g, "").trim().slice(0, 80);
  return clean || null;
}
