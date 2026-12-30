import { z } from "zod";
export const arts = {
  clock: ["Jam & kembang api", "#102449"],
  moon: ["Bulan & pelita", "#074744"],
  eid: ["Ketupat", "#075744"],
  santa: ["Santa & salju", "#153c56"],
  lantern: ["Lampion", "#86192a"],
  flag: ["Merah putih", "#8c1631"],
  lotus: ["Teratai", "#422e62"],
  candle: ["Lilin", "#243659"],
  city: ["Kota", "#153f63"],
  bali: ["Meru", "#463252"],
};
type Art = keyof typeof arts;
const date = z.string().date();
export const themes = z.object({
  enabled: z.boolean(),
  motion: z.boolean(),
  events: z
    .array(
      z
        .object({
          id: z.string().regex(/^[a-z0-9-]{1,50}$/),
          art: z.enum(Object.keys(arts) as [Art, ...Art[]]),
          title: z.string().trim().min(1).max(48),
          message: z.string().trim().max(95),
          start: date,
          end: date,
        })
        .refine(
          (e) =>
            e.start <= e.end &&
            Date.parse(e.end) - Date.parse(e.start) < 366 * 86400000,
        ),
    )
    .max(60)
    .refine((a) => new Set(a.map((e) => e.id)).size === a.length),
});
export type Config = z.infer<typeof themes>;
export type Theme = Config["events"][number];
function preset(
  id: string,
  art: Art,
  start: string,
  end: string,
  title: string,
  message: string,
): Theme {
  const iso = (d: string) => (d.length === 5 ? "2027-" + d : d);
  return { id, art, start: iso(start), end: iso(end || start), title, message };
}
export const defaults: Config = {
  enabled: true,
  motion: true,
  events: [
    preset(
      "new-year",
      "clock",
      "2026-12-29",
      "01-03",
      "Happy New Year 2027",
      "Untuk setiap langkah baru dan pelanggan yang kembali. Selamat tahun baru!",
    ),
    preset(
      "isra",
      "moon",
      "01-05",
      "",
      "Memperingati Isra Mikraj",
      "Semoga perjalanan kita senantiasa dipenuhi kebaikan.",
    ),
    preset(
      "imlek",
      "lantern",
      "02-05",
      "02-07",
      "Selamat Tahun Baru Imlek",
      "Gong Xi Fa Cai! Semoga sehat dan sejahtera sepanjang tahun.",
    ),
    preset(
      "ramadan",
      "moon",
      "02-08",
      "03-09",
      "Marhaban ya Ramadan",
      "Selamat menunaikan ibadah puasa. Semoga penuh berkah.",
    ),
    preset(
      "nyepi",
      "bali",
      "03-08",
      "",
      "Selamat Hari Suci Nyepi",
      "Dalam hening, semoga kita menemukan kedamaian.",
    ),
    preset(
      "fitri",
      "eid",
      "03-10",
      "03-14",
      "Selamat Idulfitri 1448 H",
      "Mohon maaf lahir dan batin. Selamat berkumpul bersama keluarga.",
    ),
    preset(
      "agung",
      "candle",
      "03-26",
      "",
      "Jumat Agung",
      "Memperingati wafat Yesus Kristus.",
    ),
    preset(
      "paskah",
      "candle",
      "03-28",
      "",
      "Selamat Paskah",
      "Semoga damai dan sukacita menyertai kita.",
    ),
    preset(
      "buruh",
      "city",
      "05-01",
      "",
      "Selamat Hari Buruh",
      "Terima kasih untuk setiap tangan yang bekerja di balik meja kasir dan dapur.",
    ),
    preset(
      "kenaikan",
      "candle",
      "05-06",
      "",
      "Kenaikan Yesus Kristus",
      "Salam damai bagi yang merayakan.",
    ),
    preset(
      "adha",
      "moon",
      "05-17",
      "",
      "Selamat Iduladha",
      "Semoga semangat berbagi terus tumbuh di sekitar kita.",
    ),
    preset(
      "waisak",
      "lotus",
      "05-20",
      "",
      "Selamat Hari Raya Waisak",
      "Semoga semua makhluk berbahagia.",
    ),
    preset(
      "pancasila",
      "flag",
      "06-01",
      "",
      "Hari Lahir Pancasila",
      "Berbeda-beda tetapi tetap satu.",
    ),
    preset(
      "muharam",
      "moon",
      "06-06",
      "",
      "Selamat Tahun Baru Islam",
      "Selamat menyambut 1 Muharam 1449 H.",
    ),
    preset(
      "maulid",
      "moon",
      "08-15",
      "",
      "Maulid Nabi Muhammad SAW",
      "Mari meneladani kasih sayang Rasulullah.",
    ),
    preset(
      "merdeka",
      "flag",
      "08-16",
      "08-18",
      "Dirgahayu Indonesia ke-82",
      "Merdeka! Terima kasih sudah mendukung usaha lokal.",
    ),
    preset(
      "natal",
      "santa",
      "12-23",
      "12-26",
      "Selamat Natal",
      "Semoga kehangatan Natal hadir di setiap rumah.",
    ),
    preset(
      "next",
      "clock",
      "12-30",
      "2028-01-02",
      "Happy New Year 2028",
      "Selamat menyambut tahun baru!",
    ),
  ],
};
export function day(now = Date.now()) {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 10);
}
export function active(c: Config, d = day()) {
  return c.enabled
    ? c.events.reduce<Theme | null>(
        (a, e) =>
          e.start <= d && d <= e.end && (!a || e.start >= a.start) ? e : a,
        null,
      )
    : null;
}
