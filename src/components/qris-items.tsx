import "./qris-items.css";

export type DisplayLine={name:string;count:number;amount:number}
const rp=(n:number)=>"Rp"+n.toLocaleString("id-ID")
export function QrisItems({lines,total,cash=0,due}:{lines:DisplayLine[];total:number;cash?:number;due:number}){
 const fee=due+cash-total
 return <section className="omz-bill" aria-label="Rincian pesanan">
 <header><h2>Rincian pesanan</h2><span>{lines.reduce((n,l)=>n+l.count,0)} item</span></header>
 <ol tabIndex={0}>{lines.map((line,index)=><li key={index}><b>{line.count}×</b><span>{line.name}</span><strong>{rp(line.amount)}</strong></li>)}</ol>
 <footer><div>Total pesanan<strong>{rp(total)}</strong></div>
 {cash>0&&<div>Bagian tunai<strong>{rp(cash)}</strong></div>}
 {fee>0&&<div>Selisih nominal QRIS<strong>{rp(fee)}</strong></div>}
 </footer>
 </section>
}
