// Tanggal kalender WIB, termasuk hari pertama dan terakhir.
// Jadwal pencairan 2026 berasal dari pemberitahuan yang diterima pengelola.
// Tambahkan tanggal terkonfirmasi untuk musim baru sebelum publikasi.
const published: Record<number, readonly [string, string, string, string]> = {
  2026: ["28 Des 2026", "29 Des 2026", "4 Jan 2027", "5 Jan 2027"],
};
const jakarta = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function settlementCalendar(now: Date = new Date()) {
  const parts = jakarta.formatToParts(now);
  const read = (key: string) =>
    Number(parts.find((p) => p.type === key)?.value);
  const year = read("year"),
    month = read("month"),
    day = read("day");
  const season = month === 1 ? year - 1 : year;
  const next = season + 1;
  const enabled = season >= 2026;
  const christmas = month === 12 && day >= 23 && day <= 27;
  const newYear = (month === 12 && day === 31) || (month === 1 && day <= 3);
  const paused = enabled && (christmas || newYear);
  const dates = published[season];
  return {
    season,
    next,
    paused,
    visible:
      enabled && ((month === 12 && day >= 16) || (month === 1 && day <= 5)),
    resume: paused
      ? christmas
        ? "28 Desember " + season
        : "4 Januari " + next
      : null,
    confirmed: !!dates,
    rows: [
      {
        range: "23–27 Des " + season,
        qris: dates?.[0] ?? "28 Des " + season,
        retail: dates?.[1] ?? "29 Des " + season,
      },
      {
        range: "31 Des " + season + " – 3 Jan " + next,
        qris: dates?.[2] ?? "4 Jan " + next,
        retail: dates?.[3] ?? "5 Jan " + next,
      },
    ],
  };
}
export function onlineQrisNotice(now = new Date()) {
  const { resume } = settlementCalendar(now);
  return resume
    ? "QRIS online dijeda selama libur Natal dan Tahun Baru karena penyesuaian jadwal pencairan. Bayar di kasir. QRIS online dibuka kembali " +
        resume +
        " pukul 00.00 WIB."
    : null;
}
export function publicPaymentRestriction(method: string, now = new Date()) {
  const notice = onlineQrisNotice(now);
  if (method === "qris") return notice;
  if (method === "counter_qris" && !notice)
    return "QRIS online sudah tersedia kembali. Muat ulang menu dan pilih pembayaran.";
  return null;
}
