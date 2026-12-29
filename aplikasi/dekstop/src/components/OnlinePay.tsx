import {useEffect,useState,useRef} from "react"
import {apiRequest} from "../lib/api/client"
import {api} from "../lib/api/api"
import {formatRupiah} from "../lib/format"
type Order=Awaited<ReturnType<typeof api.order>>
type Ticket={code:string;bank:string;expected:number;fee:number;expires:string;live:boolean}
export function OnlinePicker({select,close,va,qris}:{select:(bank:string)=>void;close:()=>void;va:boolean;qris:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} className="release-panel" onCancel={close}><small>ONLINE PAY</small><h2>Pilih metode pembayaran</h2>
 {qris?<button className="release-install" onClick={()=>select("")}>QRIS</button>:<p>QRIS nonaktif untuk cabang ini.</p>}
 <h3>Virtual Account</h3>
 {va?<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>{["PERMATA","BRI","MANDIRI","BNI","BNC"].map(b=><button key={b} onClick={()=>select(b)}>{b==="BNC"?"NeoBank":b} VA</button>)}</div>:<p>VA belum aktif untuk cabang ini.</p>}
 <button style={{marginTop:18}} onClick={close}>Batal</button></dialog>
}
export function VaPanel({order,bank,token,tenantId,onPaid,leave}:{order:Order;bank:string;token:string;tenantId:string;onPaid:(o:Order)=>void;leave:()=>void}){
 const [ticket,set]=useState<Ticket>(),[error,warn]=useState(""),[retry,again]=useState(0)
 const [now,tick]=useState(Date.now())
 useEffect(()=>{
 let alive=true
 const poll=async()=>{try{const next=await api.order(order.id,token,tenantId);if(alive&&next.paid_at)onPaid(next)}catch{if(alive)warn("Belum dapat memeriksa pembayaran. Periksa jaringan.")}}
 const id=setInterval(()=>{tick(Date.now());void poll()},4000)
 warn("")
 apiRequest<Ticket>("/v1/payments/va",{method:"POST",body:{id:order.id,bank},token,tenantId,idempotencyKey:"va-"+order.id}).then(x=>{if(alive)set(x)}).catch(()=>{if(alive)warn("Belum dapat memuat VA. Periksa status sebelum membayar.")})
 return ()=>{alive=false;clearInterval(id)}
 },[order.id,bank,token,tenantId,retry])
 return <section className="card" style={{maxWidth:560,padding:28,margin:"5vh auto"}}>
 <h2>Virtual Account · {ticket?.bank||bank}</h2>
 {ticket?Date.parse(ticket.expires)>now?<>{!ticket.live&&<p>SANDBOX · Jangan bayar dengan uang asli</p>}
 <strong style={{fontSize:30,overflowWrap:"anywhere"}}>{ticket.code}</strong><h2>{formatRupiah(ticket.expected)}</h2>
 <p>Biaya bank {formatRupiah(ticket.fee)} · Periksa total di bank.</p>
 <p>Berlaku hingga {new Date(ticket.expires).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</p>
 <p>Menunggu konfirmasi pembayaran otomatis.</p></>:<p>VA kedaluwarsa. Periksa status transaksi.</p>:!error&&<p>Menyiapkan nomor pembayaran…</p>}
 {error&&<p role="alert">{error} <button onClick={()=>again(n=>n+1)}>Periksa lagi</button></p>}
 <button className="btn" onClick={leave}>Simpan dan kembali ke kasir</button></section>
}
