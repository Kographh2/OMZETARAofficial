"use client";
import { useState, useEffect } from "react";
import "./pay-ticket.css";
export const bankNames = {
  BRI: "BRI",
  BNI: "BNI",
  MANDIRI: "Mandiri",
  PERMATA: "Permata",
  BNC: "NeoBank",
};
const names: Record<string, string> = {
  ...bankNames,
  QRIS: "QRIS",
  ALFAMART: "Alfamart",
  INDOMARET: "Indomaret",
};
export function PayLogo({ code }: { code: string }) {
  return (
    <span className="oz-method">
      {names[code] && (
        <img
          alt=""
          src={"/pay/" + code + (code === "QRIS" ? ".svg" : ".png")}
        />
      )}
      {names[code] || code}
    </span>
  );
}
export function PayChoices({
  care,
}: {
  care: { qris: boolean; va: boolean; retail: boolean };
}) {
  return (
    <div>
      {(
        [
          { id: "qris", title: "Scan QR", codes: ["QRIS"] },
          { id: "va", title: "Virtual Account", codes: Object.keys(bankNames) },
          {
            id: "retail",
            title: "Gerai ritel",
            codes: ["ALFAMART", "INDOMARET"],
          },
        ] as const
      ).map((g) => (
        <fieldset key={g.id} disabled={care[g.id]} className="oz-field">
          <legend>
            {g.title}
            {care[g.id] && " · Sedang dalam perbaikan"}
          </legend>
          <div className="oz-options">
            {g.codes.map((code) => (
              <label key={code}>
                <input required type="radio" name="channel" value={code} />
                <PayLogo code={code} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
const money = (n: number) => "Rp" + Number(n).toLocaleString("id-ID");
export function PayTicket({
  channel,
  amount,
  fee,
  code,
  barcode,
  image,
  expires,
  live,
}: {
  channel: string;
  amount: number;
  fee?: number;
  code?: string;
  barcode?:string;
  image?: string | null;
  expires?: string | null;
  live?: boolean;
}) {
  const [now, tick] = useState(0),
    [message, say] = useState("");
  useEffect(() => {
    tick(Date.now());
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const due = expires ? Date.parse(expires) : 0;
  const sec = due && now ? Math.max(0, Math.ceil((due - now) / 1000)) : null;
  const retail = ["ALFAMART", "INDOMARET"].includes(channel);
  const expired = sec === 0 || (!!expires && !due);
  return (
    <section className="oz-pay" aria-label="Instruksi pembayaran">
      <header>
        <span>OMZETARA</span>
        <PayLogo code={channel} />
      </header>
      <div className="oz-content">
        <div className="oz-state" role="status">
          {expired ? "Waktu pembayaran habis" : "Menunggu pembayaran"}
        </div>
        <small>Total pembayaran</small>
        <strong className="oz-amount">{money(amount)}</strong>
        {!!fee && (
          <small>
            Biaya kanal {money(fee)} · Cocokkan total di aplikasi atau gerai.
          </small>
        )}
        {live === false && (
          <p role="alert">SANDBOX · Jangan gunakan uang asli.</p>
        )}
        {expired ? (
          <p>Periksa status pesanan sebelum membuat tagihan baru.</p>
        ) : image ? (
          <>
            <img className="oz-qr" src={image} alt="QRIS pembayaran" />
            <p>Pindai dengan aplikasi bank atau dompet digital.</p>
          </>
        ) : code && channel !== "QRIS" ? (
          <>
            <div className="oz-number">
              <small>
                {retail ? "Kode pembayaran" : "Nomor Virtual Account"}
              </small>
              {retail&&barcode&&<img src={barcode} alt="Barcode pembayaran gerai" style={{width:"100%",height:"auto",display:"block",marginBlock:10}}/>}
              <b>{code}</b>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code);
                    say("Tersalin");
                  } catch {
                    say("Pilih nomor dan salin manual");
                  }
                }}
              >
                {message || "Salin nomor"}
              </button>
            </div>
            <p>
              {retail
                ? "Tunjukkan kode ini kepada kasir gerai."
                : "Buka aplikasi " +
                  (names[channel] || "bank") +
                  ", pilih pembayaran Virtual Account, lalu masukkan nomor di atas. Periksa nama penerima dan total sebelum konfirmasi."}
            </p>
          </>
        ) : (
          <p>Kode belum tersedia. Periksa status pembayaran.</p>
        )}
        {due > 0 && !expired && (
          <footer>
            <span>
              Batas pembayaran
              <br />
              {new Date(due).toLocaleString("id-ID", {
                timeZone: "Asia/Jakarta",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              WIB
            </span>
            {sec !== null && (
              <b>
                {[Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
                  .map((n) => String(n).padStart(2, "0"))
                  .join(":")}
              </b>
            )}
          </footer>
        )}
        <small>
          Sudah membayar? Tunggu konfirmasi otomatis. Jangan bayar ulang.
        </small>
      </div>
    </section>
  );
}
