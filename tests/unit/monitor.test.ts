import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/monitor/route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
}));
const host = "product.omzetara.biz.id";
const url = "https://" + host + "/api/monitor";
const challenge = "c".repeat(64);
const code = "XP2S48";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function submit(origin = "https://" + host) {
  return POST(
    new NextRequest(url, {
      method: "POST",
      headers: { host, origin, "Content-Type": "application/json" },
      body: JSON.stringify({ challenge, code }),
    }),
  );
}
describe("Monitor 2 viewer", () => {
  it("denies missing viewer cookies and cross-site pairing", async () => {
    expect((await GET(new NextRequest(url))).status).toBe(401);
    expect((await submit("https://other.example")).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not issue a cookie for a rejected claim", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    const res = await submit();
    expect(res.status).toBe(401);
    expect(res.headers.has("set-cookie")).toBe(false);
  });
  it("shows queue only on authenticated idle displays and prioritizes active QRIS", async () => {
    const request=()=>new NextRequest(url,{headers:{cookie:"omz_qris_view="+challenge}});
    const board={store:"Kopi",slug:"kopi",promo:"Promo",tickets:[{number:"O1",called:null}]};
    rpc.mockResolvedValueOnce({data:{state:"idle"}}).mockResolvedValueOnce({data:board});
    expect(await (await GET(request())).json()).toMatchObject({state:"idle",board});
    rpc.mockResolvedValueOnce({data:{state:"qris"}});
    expect(await (await GET(request())).json()).toEqual({state:"qris"});
    expect(rpc).toHaveBeenLastCalledWith("qris_monitor_read",{p_viewer:digest(challenge)});
  });
  it("verifies the TV identifier with the same one-time challenge and code",async()=>{
    const tv="AB1234CD5678";
    const key=digest("tv:"+tv.toLowerCase());
    rpc.mockResolvedValueOnce({data:"desktop",error:null});
    const response=await POST(new NextRequest(url,{
      method:"POST",headers:{host,origin:"https://"+host,"Content-Type":"application/json"},
      body:JSON.stringify({challenge:tv,code})
    }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith("qris_monitor_claim",expect.objectContaining({p_challenge:digest(key),p_code:digest(key+":"+code)}));
  });
  it("keeps a dedicated QRIS viewer idle without reading queue data",async()=>{
    rpc.mockClear();
    rpc.mockResolvedValueOnce({data:{state:"idle",purpose:"qris"},error:null}).mockResolvedValueOnce({data:null,error:null});
    const res=await GET(new NextRequest(url,{headers:{cookie:"omz_qris_view="+challenge}}));
    expect(await res.json()).toEqual({state:"idle",purpose:"qris"});
    expect(rpc.mock.calls.map(c=>c[0])).toEqual(["qris_monitor_read","display_viewer"])
    expect(rpc).toHaveBeenLastCalledWith("display_viewer",{v:digest(challenge),k:null,val:null});
  });
  it("offers a points scanner after verified payment and keeps active QRIS exclusive",async()=>{
    rpc.mockClear()
    const scan={kind:"member",ticket:"ticket"}
    rpc.mockResolvedValueOnce({data:{state:"paid",purpose:"qris"}}).mockResolvedValueOnce({data:scan})
    const request=()=>new NextRequest(url,{headers:{cookie:"omz_qris_view="+challenge}})
    expect(await (await GET(request())).json()).toMatchObject({scan})
    rpc.mockResolvedValueOnce({data:{state:"qris",purpose:"qris"}})
    expect(await (await GET(request())).json()).toEqual({state:"qris",purpose:"qris"})
    expect(rpc.mock.calls.map(c=>c[0])).toEqual(["qris_monitor_read","display_viewer","qris_monitor_read"])
  })
  it.each([
    ["desktop", "dekstop"],
    ["tablet", "tablet"],
  ])(
    "routes a %s installation without exposing credentials",
    async (platform, path) => {
      rpc.mockResolvedValueOnce({ data: platform, error: null });
      const res = await submit();
      expect(await res.json()).toEqual({ path: "/qris/app/" + path });
      const cookie = res.cookies.get("omz_qris_view")!;
      expect(cookie).toMatchObject({
        secure: true,
        httpOnly: true,
        sameSite: "strict",
      });
      expect(rpc).toHaveBeenLastCalledWith("qris_monitor_claim", {
        p_challenge: digest(challenge),
        p_code: digest(challenge + ":" + code),
        p_viewer: digest(cookie.value),
      });
      rpc.mockResolvedValueOnce({ data: { state: "idle" }, error: null });
      rpc.mockResolvedValueOnce({ data: null, error: null });
      const view = await GET(
        new NextRequest(url, {
          headers: { cookie: "omz_qris_view=" + cookie.value },
        }),
      );
      expect(await view.json()).toEqual({ state: "idle" });
      expect(view.headers.get("cache-control")).toContain("no-store");
      expect(rpc).toHaveBeenCalledWith("qris_monitor_read", {
        p_viewer: digest(cookie.value),
      });
      expect(rpc).toHaveBeenLastCalledWith("queue_monitor", {
        p_viewer: digest(cookie.value),
      });
    },
  );
});
