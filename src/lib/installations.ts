"use server";

import { createHash, randomBytes, randomInt } from "node:crypto";
import QRCode from "qrcode";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const expiry = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
const uuid = z.string().uuid();

export async function issue(_: unknown, form: FormData) {
  const { user } = await requireSuperAdmin();
  const target = z
    .tuple([uuid, uuid, uuid])
    .safeParse(String(form.get("target")).split("/"));
  const platform = z
    .enum(["desktop", "tablet"])
    .safeParse(form.get("platform"));
  if (
    !target.success ||
    !platform.success ||
    !rateLimit("issue:" + user.id, 20, 60000).ok
  )
    return { error: "Periksa pilihan atau coba lagi dalam satu menit." };
  const [tenant_id, branch_id, admin_id] = target.data;
  const secret = randomBytes(16).toString("hex");
  const qr = await QRCode.toDataURL(
    getAppUrl() + "/applications/credential#" + secret,
    { width: 280 },
  );
  const expires_at = expiry(30);
  const { error } = await createAdminClient()
    .from("pos_installations")
    .insert({
      tenant_id,
      branch_id,
      admin_id,
      platform: platform.data,
      issued_by: user.id,
      invitation_hash: hash(secret),
      expires_at,
    });
  if (error)
    return {
      error: "Gagal membuat akses. Periksa cabang, admin, dan lisensi.",
    };
  return {
    qr,
    secret,
    expires_at,
    target: target.data.join("/"),
    platform: platform.data,
  };
}

export async function claim(_: unknown, form: FormData) {
  const { tenant, user, access } = await requireTenantAdmin();
  if (!access.canWrite) return { error: access.message };
  const manager = z
    .string()
    .trim()
    .min(1)
    .max(80)
    .safeParse(form.get("manager"));
  const key = z
    .string()
    .trim()
    .regex(/^[a-f0-9]{32}$/)
    .safeParse(form.get("key"));
  if (!rateLimit("claim:" + user.id, 8, 60000).ok)
    return { error: "Coba lagi dalam satu menit." };
  if (!manager.success || !key.success)
    return { error: "Periksa nama dan kredensial." };
  const pin = String(randomInt(10000000, 100000000));
  const expires_at = expiry(5);
  const { data } = await createAdminClient()
    .from("pos_installations")
    .update({
      manager: manager.data,
      invitation_hash: null,
      pin_hash: hash(pin),
      expires_at,
    })
    .eq("tenant_id", tenant.id)
    .eq("admin_id", user.id)
    .eq("invitation_hash", hash(key.data))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (!data)
    return {
      error: "Kredensial tidak sesuai, kedaluwarsa, atau sudah dipakai.",
    };
  return { pin, id: String(data.id), expires_at };
}

export async function installations() {
  const { tenant, user } = await requireTenantAdmin();
  const db = await createServerSupabase();
  const { data, error } = await db
    .from("pos_installations")
    .select(
      "id,manager,platform,connected_at,revoked_at,expires_at,branches(name)",
    )
    .eq("tenant_id", tenant.id)
    .eq("admin_id", user.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) return null;
  return data.map((row) => ({
    ...row,
    branch: [row.branches].flat()[0]?.name,
  }));
}

export async function revoke(id: string) {
  const { tenant, user } = await requireTenantAdmin();
  if (!uuid.safeParse(id).success) return false;
  const { data } = await createAdminClient()
    .from("pos_installations")
    .update({
      revoked_at: new Date().toISOString(),
      invitation_hash: null,
      pin_hash: null,
      token_hash: null,
    })
    .eq("id", id)
    .eq("tenant_id", tenant.id)
    .eq("admin_id", user.id)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();
  return !!data;
}
