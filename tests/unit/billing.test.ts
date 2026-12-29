import {describe,expect,it,vi,afterEach} from "vitest"
import * as provider from "../../apps/api/src/lib/binderpay"
import {banks,channels,money,vaResult,billingConfig} from "../../apps/api/src/lib/billing"
describe("Metode pembayaran OMZETARA",()=>{
 afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})
 it("memakai satu proyek untuk lisensi dan toko milik merchant saja",()=>{
 const id="ab190def-1789-485a-ac4e-29a5db058cd7"
 const cfg:provider.BinderPayConfig={partnerId:"owner",baseUrl:"https://api-sandbox.binderpay.id",channelId:"QRIS",privateKey:"test",publicKey:"test",environment:"sandbox"}
 vi.spyOn(provider,"getBinderPayConfig").mockReturnValue(cfg)
 vi.stubEnv("BINDERPAY_STORE_PROJECTS",undefined)
 vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID",id)
 expect(billingConfig()).toBe(cfg)
 expect(billingConfig(id)).toBe(cfg)
 expect(billingConfig("ab190def-1789-485a-ac4e-29a5db058cd8")).toBeNull()
 expect(billingConfig("")).toBeNull()
 vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID","")
 expect(billingConfig(id)).toBeNull()
 })
 it.each(["ALFAMART","INDOMARET"])("menyediakan %s hanya untuk lisensi",name=>{
 expect(channels.safeParse(name).success).toBe(true)
 expect(banks.safeParse(name).success).toBe(false)
 })
 it.each(["BCA","FASTPAY","CIMB","MUAMALAT","SINARMAS"])("menolak kanal nonaktif %s",name=>{
 expect(channels.safeParse(name).success).toBe(false)
 })
 it("menerima nominal rupiah utuh",()=>{
 expect(money.parse({currency:"IDR",value:"15300.00"}).value).toBe(15300)
 for(const value of ["15.3","-1","1e4","0.01"])expect(money.safeParse({currency:"IDR",value}).success).toBe(false)
 expect(money.safeParse({currency:"USD",value:"15300"}).success).toBe(false)
 })
 it("mengharuskan kontrak dan referensi dari penyedia",()=>{
 expect(vaResult.safeParse({responseCode:"2002700",virtualAccountData:{virtualAccountNo:"12345"}}).success).toBe(false)
 })
 it("tidak menggunakan akun platform untuk VA toko",()=>{
 vi.stubEnv("BINDERPAY_STORE_PROJECTS","{}")
 expect(billingConfig("unknown")).toBeNull()
 })
})
