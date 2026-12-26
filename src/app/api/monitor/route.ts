import { getAppUrl } from "@/lib/config";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";

const name = "omz_qris_view";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = z.string().regex(/^[a-f0-9]{64}$/);
const claim = z
  .object({
    challenge: z.union([secret, z.string().regex(/^[a-fA-F0-9]{12}$/)]),
    code: z.string().regex(/^[A-Z0-9]{6}$/),
  })
  .strict();
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  return (
    !!host &&
    (origin === "https://" + host ||
      (process.env.NODE_ENV !== "production" && origin === "http://" + host))
  );
}
export async function POST(req: NextRequest) {
  if (
    !sameOrigin(req) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return json({}, 403);
  if (
    !rateLimit(requestKeyFromHeaders(req.headers, "qris-claim"), 20, 60000).ok
  )
    return json({}, 429);
  const input=await req.json().catch(()=>null);
  if(input?.ticket){
    const viewer=secret.safeParse(req.cookies.get(name)?.value)
    const scan=z.object({ticket:z.string().uuid(),value:z.string().max(110)}).strict().safeParse(input)
    if(!viewer.success||!scan.success)return json({},400)
    const {data,error}=await createAdminClient().rpc("display_viewer",{v:hash(viewer.data),k:scan.data.ticket,val:scan.data.value})
    return error||!data?json({},409):json(data)
  }
  const body = claim.safeParse(input);
  if (!body.success) return json({}, 400);
  const { code } = body.data;
  const challenge =
    body.data.challenge.length === 12
      ? hash("tv:" + body.data.challenge.toLowerCase())
      : body.data.challenge;
  const viewer = randomBytes(32).toString("hex");
  const { data, error } = await createAdminClient().rpc("qris_monitor_claim", {
    p_challenge: hash(challenge),
    p_code: hash(challenge + ":" + code),
    p_viewer: hash(viewer),
  });
  if (error) return json({}, 503);
  if (data !== "desktop" && data !== "tablet") return json({}, 401);
  const reply = json({
    path: data === "desktop" ? "/qris/app/dekstop" : "/qris/app/tablet",
  });
  reply.cookies.set(name, viewer, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === "production" ||
      req.nextUrl.protocol === "https:",
    sameSite: "strict",
    path: "/",
    maxAge: 28800,
  });
  return reply;
}
export async function GET(req: NextRequest) {
  const key = secret.safeParse(req.cookies.get(name)?.value);
  if (!key.success) return json({}, 401);
  const { data, error } = await createAdminClient().rpc("qris_monitor_read", {
    p_viewer: hash(key.data),
  });
  if (error) return json({}, 503);
  if (!data) return json({}, 401);
  if((data.state==="idle"||data.state==="paid")&&data.purpose==="qris"){
    const {data:scan}=await createAdminClient().rpc("display_viewer",{v:hash(key.data),k:null,val:null})
    if(scan)return json({...data,scan})
  }
  if (data.state === "idle" && data.purpose !== "qris") {
    const { data: board } = await createAdminClient().rpc("queue_monitor", {
      p_viewer: hash(key.data),
    });
    if (board)
      return json({ ...data, board: { ...board, menuBase: getAppUrl() } });
  }
  return json(data);
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return json({}, 403);
  const key = secret.safeParse(req.cookies.get(name)?.value);
  if (key.success) {
    const { error } = await createAdminClient()
      .from("qris_monitors")
      .delete()
      .eq("viewer_hash", hash(key.data));
    if (error) return json({}, 503);
  }
  const reply = json({});
  reply.cookies.delete(name);
  return reply;
}
