import { requireSuperAdmin } from "@/lib/auth";
import { loadThemes } from "@/lib/event-store";
import { day } from "@/lib/event-themes";
import Editor from "./editor";
export default async function Page() {
  await requireSuperAdmin();
  const data = await loadThemes().catch(() => null);
  return data ? (
    <Editor {...data} today={day()} />
  ) : (
    <p role="alert">
      Jadwal tidak dapat dimuat. Periksa koneksi dan migrasi
      0042_event_themes.sql, lalu muat ulang.
    </p>
  );
}
