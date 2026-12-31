import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { getPublicSupabaseConfig } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/lib/auth";
import type { Data } from "./model";

export async function shopAuth() {
  const cfg = getPublicSupabaseConfig();
  if (!cfg) throw Error("CONFIG");
  const jar = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookieOptions: {
      name: "omzeshop-v1",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list: { name: string; value: string; options: CookieOptions }[]) {
        try {
          for (const c of list) jar.set(c.name, c.value, c.options);
        } catch {
          /* Refresh through a server action. */
        }
      },
    },
  });
}
export async function actor(staff: boolean) {
  if (staff) return (await requireSuperAdmin()).user.id;
  const auth = await shopAuth();
  return (await auth.auth.getUser()).data.user?.id ?? null;
}
export async function readShop(staff: boolean): Promise<Data | null> {
  const a = await actor(staff);
  const { data, error } = await createAdminClient().rpc("shop_state_v1", {
    a,
    staff,
  });
  if (error || !data) return null;
  for (const k of [
    "orders",
    "products",
    "ledger",
    "accounts",
    "payouts",
    "stores",
  ])
    data[k] ??= [];
  if (a && (staff || data.me) && !data.blocked) {
    const { data: wallet } = await createAdminClient().rpc("omzepay_state", {
      a,
      staff,
    });
    if (wallet) data.wallet = wallet;
  }
  if (!staff && !data.blocked) {
    const ratings = await createAdminClient().rpc("shop_ratings", { a });
    data.ratings = ratings.data ?? undefined;
  }
  if (!staff && a && data.me && !data.blocked) {
    const db = createAdminClient();
    const [avatar, history] = await Promise.all([
      db.from("shop_avatars").select("image").eq("account_id", a).maybeSingle(),
      db.rpc("shop_credit_history", { account: a }),
    ]);
    data.history = history.data ?? undefined;
    if (avatar.data?.image)
      data.avatar = "data:image/webp;base64," + avatar.data.image;
  }
  return data as Data;
}
