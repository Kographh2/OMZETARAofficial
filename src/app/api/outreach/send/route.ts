import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/config";
import { details, senderSchema, transport } from "@/lib/outreach/server";
import { mail, offer, safeText } from "@/lib/outreach/content";
import { rateLimit } from "@/lib/rate-limit";
export const maxDuration = 30;
export async function POST(req: Request) {
  if (
    Number(req.headers.get("content-length")) > 128 ||
    !rateLimit("outreach-worker", 100, 60000).ok
  )
    return new Response(null, { status: 429 });
  const input = z
    .object({ job: z.string().uuid() })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const ticket = input.data.job,
    db = createAdminClient();
  const { data } = await db.rpc("take_outreach", { ticket });
  if (!data) return new Response(null, { status: 404 });
  let ok = false;
  try {
    const sender = senderSchema.parse(data),
      config = await details();
    if (!config) throw Error();
    const reply = config.reply || sender.sender;
    const template = offer({
      ...config,
      reply,
      business: safeText.parse(data.business),
    });
    const stop =
      getAppUrl() +
      "/api/outreach/stop/" +
      z.string().uuid().parse(data.optout);
    const result = await transport(sender).sendMail({
      from: { name: "OMZETARA", address: sender.sender },
      to: mail.parse(data.email),
      replyTo: reply,
      subject: template.subject,
      text:
        template.body +
        "\n\nAnda menerima penawaran ini karena telah menyetujui informasi produk OMZETARA.\nBerhenti menerima email: " +
        stop,
      headers: {
        "List-Unsubscribe": "<" + stop + ">",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    ok = result.accepted.length === 1;
  } catch {
    ok = false;
  }
  const { error } = await db.rpc("finish_outreach", { ticket, ok });
  return new Response(null, { status: ok && !error ? 204 : 502 });
}
