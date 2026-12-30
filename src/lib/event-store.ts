import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { themes, defaults } from "./event-themes";
export async function loadThemes() {
  const { data, error } = await createAdminClient()
    .from("event_themes")
    .select("payload,revision")
    .eq("singleton", true)
    .single();
  if (error || !data) throw Error("Tema tidak tersedia");
  return {
    config: themes.parse(data.payload ?? defaults),
    revision: String(data.revision),
  };
}
