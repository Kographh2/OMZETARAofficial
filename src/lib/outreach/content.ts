import { z } from "zod";
export const categories = {
  makanan: '["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]',
  ritel:
    '["shop"~"^(convenience|supermarket|bakery|grocery|clothes|greengrocer)$"]',
  jasa: '["shop"~"^(laundry|hairdresser|beauty|car_repair|motorcycle_repair|copyshop)$"]',
};
export const citySchema = z
  .string()
  .trim()
  .regex(/^[\p{L}][\p{L} .'-]{1,65}$/u);
export const safeText = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[^\r\n\u0000-\u001f]+$/);
export const mail = z.string().trim().email().max(254).toLowerCase();
export const site = z
  .string()
  .max(400)
  .url()
  .refine((s) => /^https?:\/\//i.test(s));
export const leadSchema = z.object({
  business: safeText,
  city: citySchema,
  email: mail,
  website: z.union([site, z.literal("")]).default(""),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9 +().-]{0,32}$/)
    .default(""),
  source: safeText,
});
export const categoriesLabel = {
  makanan: "Kuliner dan kafe",
  ritel: "Toko dan ritel",
  jasa: "Jasa dan bengkel",
};
export function maps(query: string) {
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(query)
  );
}
export function osmQuery(city: string, category: keyof typeof categories) {
  const name = citySchema.parse(city).replaceAll(".", "[.]");
  return `[out:json][timeout:14];area["ISO3166-1"="ID"]["admin_level"="2"]->.idn;
 rel(area.idn)["boundary"="administrative"]["name"~"^(Kota |Kabupaten |Kota Administrasi )?${name}$",i];map_to_area->.region;
 nwr(area.region)${categories[category]}["name"][~"^(contact:)?(email|phone|website)$"~"."];out tags 60;`;
}
export type Business = {
  business: string;
  email: string;
  phone: string;
  website: string;
  source: string;
  city: string;
};
export function parseResults(raw: unknown, city: string) {
  const result = z
    .object({
      elements: z
        .array(
          z.object({
            type: z.enum(["node", "way", "relation"]),
            id: z.number().int().positive(),
            tags: z.record(z.string()),
          }),
        )
        .max(60),
    })
    .parse(raw);
  const unique = new Map<string, Business>();
  for (const { tags: t, type, id } of result.elements) {
    const business = safeText.safeParse(t.name);
    if (!business.success) continue;
    const email =
      mail.safeParse((t["contact:email"] || t.email || "").split(";")[0])
        .data || "";
    const phone =
      leadSchema.shape.phone.safeParse(
        (t["contact:phone"] || t.phone || "").split(";")[0],
      ).data || "";
    const website =
      site.safeParse(t["contact:website"] || t.website).data || "";
    if (!email && !phone && !website) continue;
    const key = email || business.data + phone + website;
    if (!unique.has(key))
      unique.set(key, {
        business: business.data,
        city,
        email,
        phone,
        website,
        source: "https://www.openstreetmap.org/" + type + "/" + id,
      });
  }
  return [...unique.values()].sort(
    (a, b) => Number(!!b.email) - Number(!!a.email),
  );
}
export type Offer = {
  business: string;
  months: number;
  phone: string;
  root: string;
  reply: string;
};
export function offer({ business, months, phone, root, reply }: Offer) {
  const promo =
    months > 0
      ? "Untuk usaha baru yang memenuhi syarat, paket Growth dapat digunakan gratis selama " +
        months +
        " bulan. Pilih Growth saat mendaftar dan pastikan total tagihan awal tertulis Rp0.\n\n"
      : "";
  return {
    subject: "Usulan untuk mempermudah tutup kas di " + business,
    body: `Yth. Bapak/Ibu Pengelola ${business},

Saat toko tutup, berapa lama waktu yang dibutuhkan untuk mencocokkan uang di laci dengan transaksi QRIS dan transfer?

Dengan OMZETARA, tim kasir dapat mencatat penjualan dan memisahkan pembayaran tunai dari pembayaran digital. Bapak/Ibu bisa memeriksa laporan tiap cabang tanpa menunggu rekap dikirim lewat chat.

${promo}Jika berkenan, kami bisa menunjukkan alurnya dengan contoh produk yang Bapak/Ibu jual, mulai dari memasukkan pesanan hingga membaca laporan akhir hari. Cukup balas email ini dengan waktu yang sesuai.

Lihat OMZETARA: https://${root}
Daftar: https://${root}/daftar

Salam,
Tim OMZETARA
WhatsApp: https://wa.me/${phone}
Email: ${reply}
Instagram: @omzetara.id`,
  };
}
