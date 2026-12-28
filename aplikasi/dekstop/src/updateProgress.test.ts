import {it,expect} from "vitest"
import {progressInfo} from "./updateProgress"
it("mengukur persentase unduhan dari byte yang diterima",()=>{
 expect(progressInfo(["download",250,1000]).percent).toBe(25)
 expect(progressInfo(["download",1000,1000]).percent).toBe(99)
 expect(progressInfo(["verify",0,null]).percent).toBe(100)
 expect(progressInfo(["install",1000,null]).title).toMatch(/Memasang/)
})
it("tidak mengarang progres jika ukuran belum diketahui",()=>{
 expect(progressInfo(["download",500000,null]).percent).toBeNull()
 expect(progressInfo(["download",500000,null]).detail).toContain("0,5 MB")
 expect(progressInfo(["check",0,null]).percent).toBeNull()
})
