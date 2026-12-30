import { createAdminClient } from "@/lib/supabase/server";
import { ReceiverPanel } from "./receiver-panel";
import { existsSync } from "node:fs";
import { releaseHash } from "@/lib/receiver-release";
export async function ReceiverSettings({
  tenant,
  slug,
  platform,
}: {
  tenant: string;
  slug: string;
  platform: boolean;
}) {
  const db = createAdminClient();
  const { data: r, error } = await db
    .from("private_receiver")
    .select("granted,merchant,payload,revision,seen,personal,partner")
    .eq("tenant_id", tenant)
    .maybeSingle();
  if (error)
    return platform ? <p>Pengaturan privat memerlukan migrasi 0043.</p> : null;
  if (!platform && !r?.granted) return null;
  const apk =
    existsSync(process.cwd() + "/private/receiver.apk") ||
    !!(
      await db
        .from("receiver_release")
        .select("digest")
        .eq("digest", releaseHash)
        .maybeSingle()
    ).data;
  const { data: s } = await db
    .from("platform_settings")
    .select("receiver_since")
    .eq("id", 1)
    .single();
  const { data: signals } = !platform
    ? await db
        .from("receiver_signals")
        .select("source,amount,received")
        .eq("tenant_id", tenant)
        .order("received", { ascending: false })
        .limit(5)
    : { data: [] };
  return (
    <ReceiverPanel
      key={slug}
      slug={slug}
      platform={platform}
      granted={!!r?.granted}
      revision={r?.revision || ""}
      merchant={r?.merchant}
      payload={r?.payload}
      approved={!!r?.partner}
      seen={r?.seen}
      personal={!!r?.personal}
      maintenance={s?.receiver_since || null}
      apk={apk}
      signals={signals || []}
    />
  );
}
