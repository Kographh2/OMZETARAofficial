import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { deviceHash, digest } from "@/lib/points";
import { getPublicSupabaseConfig } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";
import { getPublicStore } from "@/lib/storefront";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";

const schema = z
  .object({
    slug: z.string().max(100),
    op: z.enum([
      "read",
      "enroll",
      "login",
      "register",
      "logout",
      "pass",
      "claim",
    ]),
    email: z.string().email().max(254).optional(),
    password: z.string().min(8).max(128).optional(),
    claim: z.string().uuid().optional(),
    reward: z.string().uuid().optional(),
  })
  .strict();
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
export async function POST(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    !req.headers.get("origin") ||
    !URL.canParse(req.headers.get("origin")!) ||
    new URL(req.headers.get("origin")!).host !== req.headers.get("host")
  )
    return fail("Permintaan ditolak", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail("Periksa data dan gunakan sandi minimal 8 karakter.");
  const { slug, op, email, password, claim, reward } = parsed.data;
  const auth = op === "login" || op === "register";
  if (
    !rateLimit(
      requestKeyFromHeaders(req.headers, auth ? "point-auth" : "points"),
      auth ? 6 : 60,
      60000,
    ).ok
  )
    return fail("Coba lagi sebentar.", 429);
  const store = await getPublicStore(slug);
  if (store.status !== "ok") return fail("Toko tidak tersedia.");
  const t = store.store.tenant.id;
  const h = await deviceHash(t);
  let account: string | null = null;
  if (auth) {
    if (!store.store.pointsEnabled) return fail("Program poin tidak aktif.");
    const cfg = getPublicSupabaseConfig();
    if (!email || !password || !cfg) return fail("Lengkapi email dan sandi.");
    const client = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const result =
      op === "register"
        ? await client.auth.signUp({ email, password })
        : await client.auth.signInWithPassword({ email, password });
    if (op === "register" && !result.data.session && !result.error)
      return NextResponse.json({
        notice: "Periksa email untuk konfirmasi, lalu masuk kembali di sini.",
      });
    if (
      result.error ||
      !result.data.session ||
      !result.data.user?.email_confirmed_at
    )
      return fail("Periksa email, sandi dan konfirmasi akun.");
    account = result.data.user.id;
  }
  const secret = randomBytes(32).toString("hex");
  const { data, error } = await createAdminClient().rpc("point_customer", {
    t,
    op: auth ? "login" : op,
    h,
    new_hash: digest(secret),
    account_id: account,
    claim_id: claim ?? null,
    reward: reward ?? null,
  });
  if (error)
    return fail(
      op === "claim"
        ? "Struk sudah diklaim, kedaluwarsa atau tidak berlaku."
        : "Poin belum dapat diproses. Muat ulang profil.",
    );
  const res = NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
  if (data.rotated || op === "logout")
    res.cookies.set("omz-p-" + t, op === "logout" ? "" : secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: op === "logout" ? 0 : 86400 * (data.linked ? 30 : 365),
    });
  return res;
}
