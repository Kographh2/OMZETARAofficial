import { describe, it, expect, vi } from "vitest";
import { bioSchema, noticeSchema, icons } from "@/lib/publications";
import { sendNotice, saveBio } from "@/app/super-admin/publication-actions";
const auth = vi.hoisted(() => vi.fn());
const write = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireSuperAdmin: auth }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ from: () => ({ upsert: write }) }),
}));
vi.mock("@/lib/audit", () => ({ writeAuditLog: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw Error(path);
  },
}));
describe("Publikasi OMZETARA", () => {
  const link = { label: "Toko", url: "https://omzetara.biz.id", icon: "Globe" };
  const bio = {
    title: "OMZETARA",
    text: "Urusan jualan, beres.",
    links: [link],
  };
  it("menerima ikon resmi dan menolak URL atau ikon asing", () => {
    expect(icons).toEqual(
      expect.arrayContaining(["Instagram", "Globe", "MessageCircle"]),
    );
    expect(bioSchema.safeParse(bio).success).toBe(true);
    for (const change of [
      { url: "javascript:alert(1)" },
      { url: "https://admin@evil.test" },
      { url: "http://example.com" },
      { icon: "constructor" },
    ]) {
      expect(
        bioSchema.safeParse({ ...bio, links: [{ ...link, ...change }] })
          .success,
      ).toBe(false);
    }
  });
  it("menolak status kosong", () => {
    expect(
      noticeSchema.safeParse({
        status: "",
        notes: "Perbaikan kasir",
        version: "0.8.0",
        id: crypto.randomUUID(),
      }).success,
    ).toBe(false);
  });
  it("mengharuskan admin platform sebelum setiap perubahan", async () => {
    auth.mockRejectedValue(Error("forbidden"));
    await expect(sendNotice(new FormData())).rejects.toThrow("forbidden");
    await expect(saveBio(new FormData())).rejects.toThrow("forbidden");
    expect(write).not.toHaveBeenCalled();
  });
  it("menetapkan versi dari rilis server", async () => {
    auth.mockResolvedValue({ user: { id: "admin" } });
    write.mockResolvedValue({ error: null });
    const form = new FormData();
    form.set("status", "Sudah diperbaiki");
    form.set("notes", "Perbaikan transaksi");
    form.set("version", "999.9.9");
    await expect(sendNotice(form)).rejects.toThrow("kind=success");
    expect(write.mock.calls[0][0].payload.version).not.toBe("999.9.9");
  });
});
