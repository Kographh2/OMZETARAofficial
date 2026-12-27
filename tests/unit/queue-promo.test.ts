import { beforeEach, describe, expect, it, vi } from "vitest";
import { configureQueue, prepareQueueUpload } from "@/lib/queue-actions";
import {
  readPromotion,
  maxPromoBytes,
  promoFileType,
  validPromoHeader,
} from "@/lib/queue-media";
const db = vi.hoisted(() => ({
  auth: vi.fn(),
  rpc: vi.fn(),
  download: vi.fn(),
  createSignedUploadUrl: vi.fn(),
  remove: vi.fn(),
  read: vi.fn(),
}));
vi.mock("@/lib/tenant", () => ({ requireTenantAdmin: db.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: () => ({ ok: true }) }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: db.read }) }) }),
    rpc: db.rpc,
    storage: {
      getBucket: async () => ({ data: { public: true } }),
      from: () => ({
        ...db,
        getPublicUrl: (path: string) => ({
          data: {
            publicUrl:
              "https://app.supabase.co/storage/v1/object/public/queue-promotions/" +
              path,
          },
        }),
      }),
    },
  }),
}));
const id = "e84fcf07-830f-475f-8803-7ebc95b99699";
const base = { mime: "image/png", size: 8 };
const input = { enabled: true, promo: { ...base, kind: "file", id } };
const owner = {
  tenant: { id: "storeA" },
  user: { id: "me" },
  access: { canWrite: true },
};
const old =
  "https://app.supabase.co/storage/v1/object/public/assets/legacy.mp4";
beforeEach(() => {
  vi.resetAllMocks();
  db.auth.mockResolvedValue(owner);
  db.read.mockResolvedValue({ data: { promo: old } });
  db.createSignedUploadUrl.mockResolvedValue({ data: { token: "stub" } });
  db.rpc.mockResolvedValue({ error: null });
  db.remove.mockResolvedValue({});
});
describe("Promosi layar antrean", () => {
  it("membatasi akses menurut peran dan lisensi", async () => {
    db.auth.mockRejectedValueOnce(Error("forbidden"));
    await expect(prepareQueueUpload(base)).rejects.toThrow("forbidden");
    db.auth.mockResolvedValue({ ...owner, access: { canWrite: false } });
    expect(await configureQueue(input)).toHaveProperty("error");
    expect(await prepareQueueUpload(base)).toHaveProperty("error");
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("menolak URL, nama tenant kiriman klien, format asing dan file di atas batas", async () => {
    for (const v of [
      { ...base, tenant: "storeB" },
      { ...base, size: maxPromoBytes + 1 },
      { ...base, mime: "image/svg+xml" },
    ]) {
      expect(await prepareQueueUpload(v)).toHaveProperty("error");
    }
    expect(
      await configureQueue({
        enabled: true,
        promo: { kind: "text", text: old },
      }),
    ).toHaveProperty("error");
    expect(db.createSignedUploadUrl).not.toHaveBeenCalled();
  });
  it("hanya mengunggah dan membaca di folder toko aktif", async () => {
    expect(await prepareQueueUpload(base)).toMatchObject({
      path: expect.stringMatching(/^tenants\/storeA\/.+\.png$/),
    });
    db.download.mockResolvedValue({
      data: new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], {
        type: "image/png",
      }),
    });
    await configureQueue(input);
    expect(db.download).toHaveBeenCalledWith("tenants/storeA/" + id + ".png");
    expect(db.rpc).toHaveBeenCalledWith(
      "queue_config",
      expect.objectContaining({
        p_actor: "me",
        p_tenant: "storeA",
        p_promo: expect.stringContaining("/storeA/"),
      }),
    );
    expect(db.remove).not.toHaveBeenCalled();
  });
  it("mempertahankan media lama jika hanya status berubah", async () => {
    expect(
      await configureQueue({ enabled: false, promo: { kind: "keep" } }),
    ).toEqual({ enabled: false, promo: old });
    expect(db.remove).not.toHaveBeenCalled();
  });
  it("mengulang video sekali tanpa mengganti objek penyimpanan", async () => {
    const keep = { enabled: true, promo: { kind: "keep" } };
    const result = await configureQueue({ ...keep, repeats: 1 });
    expect(result).toEqual({ enabled: true, promo: old + "#repeat=1" });
    expect(readPromotion(old + "#repeat=1")).toEqual({ src: old, repeats: 1 });
    db.read.mockResolvedValue({ data: { promo: old + "#repeat=1" } });
    expect(await configureQueue({ ...keep, repeats: 0 })).toEqual({
      enabled: true,
      promo: old,
    });
    expect(db.remove).not.toHaveBeenCalled();
    expect(await configureQueue({ ...keep, repeats: 4 })).toHaveProperty(
      "error",
    );
  });
  it("menyimpan urutan per toko tanpa menerima referensi dari toko lain",async()=>{
 const prior=[old,"Promo pagi"];
 db.read.mockResolvedValue({data:{playlist:prior,promo:old}});
 const sequence={expected:prior,order:[1,0],editing:0};
 const request={enabled:true,promo:{kind:"keep"},repeats:1,sequence};
 expect(await configureQueue({...request,sequence:{...sequence,expected:["asing"]}})).toHaveProperty("error");
 expect(db.rpc).not.toHaveBeenCalled();
 await configureQueue(request);
 expect(db.rpc).toHaveBeenCalledWith("queue_config_playlist",expect.objectContaining({p_tenant:"storeA",p_playlist:["Promo pagi",old+"#repeat=1"]}));
 expect(db.remove).not.toHaveBeenCalled();
 });
  it("menolak berkas yang diganti ekstensinya", async () => {
    db.download.mockResolvedValue({
      data: new Blob(["not-a-png".slice(0, 8)], { type: "image/png" }),
    });
    expect(await configureQueue(input)).toHaveProperty("error");
    expect(db.rpc).not.toHaveBeenCalled();
    expect(promoFileType("foto.jpeg", "image/jpeg")).toBe("image/jpeg");
    expect(promoFileType("foto.png", "video/mp4")).toBeUndefined();
    expect(
      validPromoHeader(
        new TextEncoder().encode("1234ftypisom1234"),
        "video/mp4",
      ),
    ).toBe(true);
  });
});
