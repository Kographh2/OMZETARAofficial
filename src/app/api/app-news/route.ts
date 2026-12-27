import { publication, noticeSchema } from "@/lib/publications";
import { getPublicSupabaseConfig } from "@/lib/config";
import release from "@/lib/windows-release.json";
export const dynamic = "force-dynamic";
export async function GET() {
  const notice = noticeSchema.safeParse(await publication("release"));
  const config = getPublicSupabaseConfig();
  return Response.json(
    {
      release,
      notice: notice.success ? notice.data : null,
      realtime: config ? { url: config.url, key: config.anonKey } : null,
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      },
    },
  );
}
