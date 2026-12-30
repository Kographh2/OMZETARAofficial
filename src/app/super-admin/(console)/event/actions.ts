"use server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { themes, type Config } from "@/lib/event-themes";
export async function save(config: Config, revision: string) {
  const { user } = await requireSuperAdmin();
  const input = themes.safeParse(config);
  if (!input.success || !z.string().uuid().safeParse(revision).success)
    return {
      error:
        "Periksa judul dan rentang tanggal setiap event (maksimal 366 hari).",
    };
  const { data, error } = await createAdminClient().rpc("save_event_themes", {
    actor: user.id,
    expected: revision,
    config: input.data,
  });
  if (error) return { error: "Gagal menyimpan tema. Coba lagi." };
  if (!data)
    return {
      error: "Jadwal telah diubah admin lain. Muat ulang sebelum menyunting.",
    };
  return { revision: String(data) };
}
