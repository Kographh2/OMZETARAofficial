import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const input = z
    .object({
      slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
      token: z.string().uuid(),
    })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const { slug, token } = input.data;
  if (!rateLimit("progress:" + token, 90, 60000).ok)
    return new Response(null, { status: 429 });
  const db = createAdminClient();
  const { data: t } = await db
    .from("tenants")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!t) return new Response(null, { status: 404 });
  const { data: o } = await db
    .from("orders")
    .select("id,paid_at,status,source")
    .eq("tenant_id", t.id)
    .eq("public_token", token)
    .maybeSingle();
  if (!o) return new Response(null, { status: 404 });
  const queue =
    o.source === "self_order" && !["cancelled", "completed"].includes(o.status)
      ? (await db.rpc("queue_progress", { p_tenant: t.id, p_order: o.id })).data
      : null;
  return Response.json(
    { queue, status: o.status, paid: !!o.paid_at },
    { headers: { "Cache-Control": "no-store" } },
  );
}
