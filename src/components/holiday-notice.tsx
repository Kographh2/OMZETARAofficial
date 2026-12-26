"use client";
import { useEffect, useState } from "react";
import { settlementCalendar } from "../lib/holiday-settlement";

export function useSettlement(initial?: number) {
  const [time, setTime] = useState(initial);
  useEffect(() => {
    const refresh = () => setTime(Date.now());
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return time === undefined ? null : settlementCalendar(new Date(time));
}

export function HolidayNotice({
  initial,
  staff = false,
}: {
  initial?: number;
  staff?: boolean;
}) {
  const calendar = useSettlement(initial);
  if (!calendar?.visible) return null;
  const { paused, resume, season, next, confirmed, rows } = calendar;
  return (
    <aside
      aria-label="Pengumuman pembayaran"
      style={{
        background: "#fff8e8",
        borderBottom: "1px solid #ebd6a6",
        color: "#533b13",
        fontSize: 13,
        lineHeight: 1.55,
        textAlign: "left",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <div style={{ maxWidth: 1152, margin: "auto", padding: "10px 16px" }}>
        <strong>
          {paused
            ? "Pembayaran hanya di kasir"
            : "Jadwal pencairan libur Natal dan Tahun Baru"}
        </strong>
        {paused && (
          <span>
            {" "}
            · Pilih tunai atau QRIS di kasir sesuai layanan toko. QRIS online
            dibuka kembali {resume} pukul 00.00 WIB.
          </span>
        )}
        <details>
          <summary
            style={{
              cursor: "pointer",
              fontWeight: 600,
              textDecoration: "underline",
              padding: "3px 0",
            }}
          >
            {staff
              ? "Lihat jadwal settlement BinderPay"
              : "Lihat jadwal dan alasan penyesuaian"}{" "}
            · {season}/{next}
          </summary>
          <div style={{ padding: "6px 0", maxWidth: 800 }}>
            <p>
              Selama 23–27 Desember {season} dan 31 Desember {season}–3 Januari{" "}
              {next} (WIB), OMZETARA menjeda QRIS online karena jadwal pencairan
              dana berubah. Pesanan tetap dapat dibuat sesuai pengaturan toko.
              Pembayaran di kasir tetap tersedia.
            </p>
            {!confirmed && (
              <p style={{ marginTop: 8, fontWeight: 700 }}>
                Perkiraan berdasarkan pola tahun sebelumnya. Tanggal pencairan
                masih menunggu pengumuman BinderPay.
              </p>
            )}
            <table
              style={{
                width: "100%",
                tableLayout: "fixed",
                borderCollapse: "collapse",
                margin: "10px 0",
                fontSize: 13,
                color: "inherit",
              }}
            >
              <caption
                style={{ textAlign: "left", fontWeight: 600, marginBottom: 6 }}
              >
                {confirmed ? "Jadwal pencairan" : "Perkiraan pencairan"} dana
                merchant
              </caption>
              <thead>
                <tr>
                  {[
                    "Tanggal transaksi",
                    "VA & QRIS",
                    "Alfamart & Indomaret",
                  ].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      style={{
                        textAlign: "left",
                        padding: "6px 6px 6px 0",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.range}>
                    {[row.range, row.qris, row.retail].map((cell) => (
                      <td
                        key={cell}
                        style={{
                          borderTop: "1px solid #ebd6a6",
                          padding: "7px 5px 7px 0",
                          verticalAlign: "top",
                        }}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Jadwal ini mengatur pencairan dana ke merchant. Pelanggan yang
              sudah membayar tidak perlu membayar ulang. Periksa status pesanan
              bersama kasir jika ada kendala.
            </p>
          </div>
        </details>
      </div>
    </aside>
  );
}
