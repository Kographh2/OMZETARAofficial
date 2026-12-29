"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
export type PointRequest = {
  op: "receipt" | "attach" | "preview" | "redeem";
  pass?: string;
  oid?: string;
};
export type PointResult = {
  ok?: boolean;
  enabled?: boolean;
  survey?: string;
  claim?: string;
  points?: number;
  credited?: boolean;
  slug?: string;
  title?: string;
  cost?: number;
};
export type PointCall = (input: PointRequest) => Promise<PointResult>;
export function PointTools({
  call,
  oid,
  scanner,base = "",onReady,
}: {
  call: PointCall;
  oid?: string;
  onReady?:(id:string)=>void;
  scanner?:(read:(pass:string)=>void)=>React.ReactNode; base?: string;
}) {
  const [data, set] = useState<PointResult>(),
    [qr, image] = useState(""),
    [pass, code] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!oid) return;
    let alive = true;
    call({ op: "receipt", oid })
      .then(async (result) => {
        const target=base.replace(/\/$/,"")+"/order/"+result.slug
        const url = result.survey||result.claim
          ? await QRCode.toDataURL(
              target+(result.survey?"/survei?t="+result.survey:"")+(result.claim?"#claim="+result.claim:""),
              { width: 300, margin: 4 },
            )
          : "";
        if (alive) {
          set(result);
          image(url);
          if(!url)onReady?.(oid);
        }
      })
      .catch(() => {
        if (alive){say("QR struk tidak tersedia. Muat ulang sebelum mencetak.");onReady?.(oid)}
      });
    return () => {
      alive = false;
    };
  }, [oid, base, call,onReady]);
  if (oid && !data?.credited && !qr)
    return (
      <small className="no-print" data-preparing-receipt={!message&&!data?"true":undefined}>
        {message || (!data ? "Menyiapkan struk…" : "")}
      </small>
    );
  return (
    <section
      style={{
        textAlign: "center",
        margin: "14px auto",
        padding: "12px 0",
        borderBlock: "1px dashed currentColor",
        breakInside: "avoid",
      }}
    >
      {oid ? (
        <>
          {data?.credited&&<b>POIN MASUK · +{data.points}</b>}
          {qr&&<div style={{fontWeight:700,fontSize:13}}>{data?.survey?"Survei kepuasan":""}{data?.claim?(data?.survey?" & ":"")+"Klaim "+data.points+" poin":""}</div>}
          {qr && (
            <>
              <img
                style={{
                  display: "block",
                  width: 158,
                  height: "auto",
                  margin: "auto",
                }}
                src={qr}
                alt="QR layanan struk" onLoad={()=>onReady?.(oid)} onError={()=>onReady?.(oid)}
              />
              <small>
                Pindai dengan kamera HP
                <br />
                Berlaku 7 hari sejak lunas{data?.claim&&<><br/><span style={{overflowWrap:"anywhere"}}>Kode klaim {data.claim}</span></>}
              </small>
            </>
          )}
        </>
      ) : (
        <b>Tukar hadiah pelanggan</b>
      )}
      {(!oid || data?.claim) && (
        <form
          className="no-print"
          style={{
            display: "grid",
            gap: 8,
            margin: "12px auto",
            maxWidth: 300,
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            wait(true);
            say("");
            try {
              const v = await call(
                oid
                  ? { op: "attach", oid, pass }
                  : { op: data?.title ? "redeem" : "preview", pass },
              );
              if (v.enabled === false) {
                say("Program poin belum aktif.");
                return;
              }
              if (!v.ok && !v.title) throw Error();
              if (oid) {
                set({ ...data,...v,claim:undefined,credited:true });
                image(data?.survey?await QRCode.toDataURL(base.replace(/\/$/,"")+"/order/"+data.slug+"/survei?t="+data.survey,{width:300,margin:4}):"");
              } else if (v.ok) {
                set(undefined);
                code("");
                say("Berhasil ditukar · " + v.title);
              } else set(v);
            } catch {
              say("Periksa kode, saldo, dan masa berlaku QR.");
              if (!oid) set(undefined);
            } finally {
              wait(false);
            }
          }}
        >
          {scanner?.(value=>{code(value);say("");if(!oid)set(undefined)})}
          <input
            aria-label="Kode poin"
            placeholder={
              oid
                ? "Scan QR anggota / ketik kode"
                : "Scan QR hadiah / ketik kode"
            }
            required
            pattern={(oid ? "P" : "R") + "[A-F0-9]{11}"}
            maxLength={12}
            style={{
              border: "1px solid #bcc6d9",
              borderRadius: 8,
              padding: 10,
              minWidth: 0,
              color: "#10234b",
              background: "white",
            }}
            value={pass}
            disabled={busy}
            onChange={(e) => {
              code(e.target.value.trim().toUpperCase());
              if (!oid) set(undefined);
              say("");
            }}
          />
          {data?.title && (
            <strong>
              {data.title} · {data.cost} poin
            </strong>
          )}
          <button
            disabled={busy}
            style={{
              background: "#10234b",
              color: "white",
              padding: 10,
              borderRadius: 8,
            }}
          >
            {busy
              ? "Memeriksa…"
              : oid
                ? "Masukkan poin"
                : data?.title
                  ? "Serahkan hadiah dan potong poin"
                  : "Periksa hadiah"}
          </button>
          <span role="status">{message}</span>
        </form>
      )}
    </section>
  );
}
