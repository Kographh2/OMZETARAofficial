export type Transfer = ["check"|"download"|"verify"|"install",number,number|null]
export function progressInfo([phase,received,size]:Transfer){
 const mb=(bytes:number)=>(bytes/1_000_000).toLocaleString("id-ID",{maximumFractionDigits:2})+" MB"
 const title={check:"Memeriksa versi",download:"Mengunduh pembaruan",verify:"Memverifikasi tanda tangan",install:"Memasang pembaruan"}[phase]
 const percent=phase==="check"?null:phase!=="download"?100:size&&size>0?Math.min(99,Math.floor(received*100/size)):null
 const detail=phase==="download"?mb(received)+(size?" dari "+mb(size):" diunduh"):phase==="check"?"Menghubungi server OMZETARA.":phase==="verify"?"Unduhan selesai. Memeriksa keamanan berkas.":"Unduhan selesai. Kasir akan dimulai ulang."
 return {title,percent,detail}
}
