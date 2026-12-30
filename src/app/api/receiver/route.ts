import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const schema = z.discriminatedUnion("op", [
  z
    .object({ op: z.literal("pair"), code: z.string().regex(/^[0-9A-F]{12}$/) })
    .strict(),
  z.object({ op: z.literal("status") }).strict(),
  z.object({ op: z.literal("rotate") }).strict(),
  z
    .object({
      op: z.literal("signal"),
      event: z.string().regex(/^[a-f0-9]{64}$/),
      source: z.string().regex(/^[a-zA-Z0-9_.]{3,150}$/),
      amount: z.number().int().positive().max(1e9),
    })
    .strict(),
]);
export async function POST(req: Request) {
  const deny = (status: number) => new Response(null, { status });
  if (Number(req.headers.get("content-length")) > 1024) return deny(413);
  const parse = schema.safeParse(await req.json().catch(() => null));
  if (!parse.success) return deny(400);
  const m = parse.data;
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (m.op !== "pair" && !token) return deny(401);
  const digest = hash(m.op === "pair" ? m.code : token!);
  if (
    !rateLimit(
      "phone:" +
        (m.op === "pair" ? req.headers.get("x-real-ip") || "pair" : digest),
      m.op === "pair" ? 8 : 90,
      60000,
    ).ok
  )
    return deny(429);
  const fresh = m.op === "pair" ? randomBytes(32).toString("hex") : undefined;
  const { data, error } = await createAdminClient().rpc("receiver_device", {
    op: m.op,
    digest,
    details: fresh ? { token: hash(fresh) } : m.op === "signal" ? m : {},
  });
  if (error || !data) return deny(error?.code === "42501" ? 403 : 503);
  return Response.json(
    { ...data, token: fresh },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
