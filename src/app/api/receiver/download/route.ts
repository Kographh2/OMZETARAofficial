import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { releaseHash } from "@/lib/receiver-release";
export const dynamic = "force-dynamic";
export async function GET() {
  const ctx = await requireTenantAdmin();
  const { data } = await createAdminClient()
    .from("private_receiver")
    .select("granted")
    .eq("tenant_id", ctx.tenant.id)
    .single();
  if (!data?.granted || !ctx.access.canWrite)
    return new Response(null, { status: 404 });
  let apk = await readFile(process.cwd() + "/private/receiver.apk").catch(
    () => null,
  );
  if (!apk) {
    const { data: release } = await createAdminClient()
      .from("receiver_release")
      .select("content")
      .eq("digest", releaseHash)
      .maybeSingle();
    if (release?.content) apk = Buffer.from(release.content, "base64");
  }
  if (!apk || createHash("sha256").update(apk).digest("hex") !== releaseHash)
    return new Response("Installer belum tersedia.", { status: 503 });
  return new Response(new Uint8Array(apk), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="OMZETARA-Penerima.apk"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
