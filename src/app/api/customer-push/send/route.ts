import * as push from "web-push";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { pushMessages, subscriptionSchema } from "@/lib/customer-push";
import { rateLimit } from "@/lib/rate-limit";
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > 128)
    return new Response(null, { status: 400 });
  const parsed = z
    .object({ job: z.string().uuid() })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  if (!rateLimit("push-delivery", 1500, 60000).ok)
    return new Response(null, { status: 429 });
  const db = createAdminClient();
  // The short-lived job ID is a single-use capability created by the database trigger.
  const { data: j, error } = await db.rpc("take_customer_push", {
    job: parsed.data.job,
  });
  if (error || !j) return new Response(null, { status: 404 });
  const s = subscriptionSchema.safeParse(j.subscription);
  const body =
    j.event === "called" && j.number
      ? "Nomor antrean " + j.number + " dipanggil."
      : pushMessages[j.event];
  if (!s.success || !body) return new Response(null, { status: 400 });
  try {
    await push.sendNotification(
      s.data,
      JSON.stringify({
        body,
        kind: j.event,
        url: "/order/" + j.slug + "/status/" + j.token,
        tag: "order-" + j.registration,
      }),
      {
        TTL: 300,
        urgency: "high",
        timeout: 8000,
        vapidDetails: {
          subject: j.origin,
          publicKey: j.publicKey,
          privateKey: j.privateKey,
        },
      },
    );
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 410 || status === 404)
      await db.from("customer_push").delete().eq("id", j.registration);
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
}
