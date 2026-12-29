import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
type Context = { params: Promise<{ token: string }> };
const headers = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};
function page(body: string) {
  return new Response(
    '<!doctype html><html lang="id"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Preferensi email OMZETARA</title><main style="max-width:420px;margin:12vh auto;padding:24px;font:16px/1.6 system-ui;color:#13274a"><strong>OMZETARA</strong>' +
      body +
      "</main></html>",
    { headers },
  );
}
export async function GET() {
  return page(
    '<h1>Berhenti menerima penawaran?</h1><form method="post"><button style="padding:12px 20px" name="confirm" value="yes">Berhenti berlangganan</button></form>',
  );
}
export async function POST(req: Request, ctx: Context) {
  const { token } = await ctx.params;
  if (
    !z.string().uuid().safeParse(token).success ||
    !rateLimit("outreach-stop:" + token, 20, 60000).ok
  )
    return new Response(null, { status: 400 });
  const f = await req.formData().catch(() => null);
  if (f?.get("confirm") !== "yes" && f?.get("List-Unsubscribe") !== "One-Click")
    return new Response(null, { status: 400 });
  const { error } = await createAdminClient().rpc("stop_outreach", { token });
  return error
    ? new Response("Silakan coba kembali.", { status: 503 })
    : page(
        "<h1>Permintaan diterima</h1><p>Anda tidak akan menerima penawaran berikutnya.</p>",
      );
}
