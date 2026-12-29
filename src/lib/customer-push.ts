import { z } from "zod";
const gateways = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
  "wns.windows.com",
  "notify.windows.com",
  "push.apple.com",
];
export const subscriptionSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((value) => {
      try {
        const u = new URL(value);
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          !u.hash &&
          u.pathname.length > 1 &&
          gateways.some(
            (host) => host === u.hostname || u.hostname.endsWith("." + host),
          )
        );
      } catch {
        return false;
      }
    }),
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}={0,2}$/),
    p256dh: z.string().regex(/^[\w-]{87}=?$/),
  }),
});
export const pushMessages: Record<string, string> = {
  ready: "Pesanan siap diambil.",
  completed: "Pesanan selesai. Terima kasih!",
  cancelled: "Pesanan dibatalkan. Buka detail untuk memeriksa status.",
  paid: "Pembayaran berhasil diterima.",
  finished: "Antrean selesai.",
  called: "Nomor antrean dipanggil.",
};
