import { createHash } from "node:crypto";
import { z } from "zod";
import * as push from "web-push";
import { getAppUrl } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { subscriptionSchema } from "@/lib/customer-push";
export const dynamic = "force-dynamic";
export async function GET() {
  const db = createAdminClient();
  const { data: row, error } = await db
    .from("customer_push_config")
    .select("public_key")
    .maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (row) return Response.json({ key: row.public_key });
  const keys = push.generateVAPIDKeys();
  const { data } = await db.rpc("init_customer_push", {
    pub: keys.publicKey,
    priv: keys.privateKey,
    base: new URL(getAppUrl()).origin,
  });
  return data
    ? Response.json({ key: data })
    : new Response(null, { status: 503 });
}
const input = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
    token: z.string().uuid(),
    subscription: subscriptionSchema,
  })
  .strict();
export async function POST(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 6000
  )
    return new Response(null, { status: 400 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { slug, token, subscription } = parsed.data;
  if (!rateLimit("push:" + token, 12, 60000).ok)
    return new Response(null, { status: 429 });
  const { data } = await createAdminClient().rpc("register_customer_push", {
    shop: slug,
    receipt: token,
    device_id: createHash("sha256").update(subscription.endpoint).digest("hex"),
    sub: subscription,
  });
  return new Response(null, { status: data ? 204 : 404 });
}
