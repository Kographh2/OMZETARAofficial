"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit";
import { bioSchema, noticeSchema } from "@/lib/publications";
import release from "@/lib/windows-release.json";

async function save(kind: "bio" | "release", form: FormData) {
  const session = await requireSuperAdmin();
  const path = kind === "bio" ? "/super-admin/bio" : "/super-admin/broadcasts";
  const payload =
    kind === "bio"
      ? bioSchema.safeParse({
          title: form.get("title"),
          text: form.get("text"),
          links: form
            .getAll("label")
            .map((label, i) => ({
              label,
              url: form.getAll("url")[i],
              icon: form.getAll("icon")[i],
            }))
            .filter((l) => l.label || l.url),
        })
      : noticeSchema.safeParse({
          id: crypto.randomUUID(),
          status: form.get("status"),
          notes: form.get("notes"),
          version: release.version,
        });
  if (!payload.success)
    redirect(path + "?kind=error&notif=Periksa+isian,+ikon+dan+alamat+HTTPS.");
  const { error } = await createAdminClient()
    .from("platform_publications")
    .upsert({
      kind,
      payload: payload.data,
      updated_at: new Date().toISOString(),
    });
  if (error)
    redirect(
      path +
        "?kind=error&notif=Gagal+menyimpan.+Periksa+koneksi+dan+migrasi+0025.",
    );
  await writeAuditLog({
    actorUserId: session.user.id,
    action: "publication." + kind,
    targetType: "platform_publications",
    metadata: { kind, version: release.version },
  });
  revalidatePath(path);
  revalidatePath("/bio");
  redirect(
    path +
      "?kind=success&notif=" +
      (kind === "bio" ? "Bio+tersimpan" : "Pengumuman+aplikasi+diterbitkan"),
  );
}
export async function saveBio(form: FormData) {
  await save("bio", form);
}
export async function sendNotice(form: FormData) {
  await save("release", form);
}
