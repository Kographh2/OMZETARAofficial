import {expect,it} from "vitest"
import {citySchema,osmQuery,parseResults,offer,mail} from "@/lib/outreach/content"
it("membatasi pencarian ke kota Indonesia dan menghindari injeksi",()=>{
 expect(citySchema.safeParse('Bandung"];out;').success).toBe(false)
 expect(osmQuery("Malang","ritel")).toContain('["ISO3166-1"="ID"]')
 expect(mail.safeParse("hello@demo.test\r\nBcc:other@demo.test").success).toBe(false)
})
it("menghapus duplikasi dan tautan yang tidak aman",()=>{
 const rows=parseResults({elements:[{type:"node",id:1,tags:{name:"Warung",email:"Demo@EXAMPLE.TEST",website:"javascript:alert(1)"}},{type:"way",id:2,tags:{name:"Warung","contact:email":"demo@example.test"}}]},"Surabaya")
 expect(rows).toHaveLength(1)
 expect(rows[0]).toMatchObject({website:"",email:"demo@example.test"})
})
it("menampilkan promo Growth sesuai konfigurasi",()=>{
 const data={business:"Toko Uji",root:"omzetara.biz.id",months:3,phone:"6281111111111",reply:"info@example.test"}
 expect(offer(data).body).toContain("gratis selama 3 bulan")
 expect(offer({...data,months:0}).body).not.toContain("gratis")
})
