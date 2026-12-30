import { loadThemes } from "@/lib/event-store";
import { active } from "@/lib/event-themes";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { config } = await loadThemes();
    const now = Date.now();
    const remaining = 86400000 - ((now + 25200000) % 86400000);
    return Response.json(
      { theme: active(config), motion: config.motion, until: now + remaining },
      {
        headers: {
          "Cache-Control":
            "public, max-age=0, s-maxage=" +
            Math.min(30, Math.floor(remaining / 1000)),
        },
      },
    );
  } catch {
    return Response.json(null, { status: 503 });
  }
}
