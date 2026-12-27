export const promoBucket = "queue-promotions";
export const maxPromoBytes = 25 * 1024 * 1024;
export const mediaTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const;
export type PromoMime = keyof typeof mediaTypes;

export function isMediaUrl(value: string) {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+\.(png|jpe?g|webp|mp4|webm)$/i.test(
    value,
  );
}
// Playback metadata stays in the URL fragment, never sent to Storage.
export function readPromotion(value: string) {
  const match = /^(.*\.(?:mp4|webm))#repeat=([1-3])$/i.exec(value);
  return match && isMediaUrl(match[1])
    ? { src: match[1], repeats: Number(match[2]) }
    : { src: value, repeats: 0 };
}
export function promoPath(tenant: string, id: string, mime: PromoMime) {
  return "tenants/" + tenant + "/" + id + "." + mediaTypes[mime];
}
export function validPromoHeader(bytes: Uint8Array, mime: PromoMime) {
  const matches = (offset: number, ...expected: number[]) =>
    expected.every((b, i) => bytes[offset + i] === b);
  const text = (offset: number, s: string) =>
    matches(offset, ...Array.from(s, (c) => c.charCodeAt(0)));
  switch (mime) {
    case "image/jpeg":
      return matches(0, 255, 216, 255);
    case "image/png":
      return matches(0, 137, 80, 78, 71, 13, 10, 26, 10);
    case "image/webp":
      return text(0, "RIFF") && text(8, "WEBP");
    case "video/mp4":
      return text(4, "ftyp") && bytes.length >= 16;
    case "video/webm":
      return (
        matches(0, 26, 69, 223, 163) &&
        new TextDecoder().decode(bytes).includes("webm")
      );
  }
}
export function promoFileType(
  name: string,
  type: string,
): PromoMime | undefined {
  const extension = name.split(".").pop()?.toLowerCase();
  return (Object.keys(mediaTypes) as PromoMime[]).find(
    (mime) =>
      (!type || type === mime) &&
      mediaTypes[mime] === (extension === "jpeg" ? "jpg" : extension),
  );
}
