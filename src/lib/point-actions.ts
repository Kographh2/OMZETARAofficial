"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import {
  requireWritableTenant,
  requireWritableTenantAdmin,
} from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import type { PointRequest, PointResult } from "@/components/point-tools";
export async function staffPoints(input: PointRequest): Promise<PointResult> {
  const ctx = await requireWritableTenant();
  const { op, pass, oid } = z
    .object({
      op: z.enum(["receipt", "attach", "preview", "redeem"]),
      pass: z
        .string()
        .regex(/^[PR][A-F0-9]{11}$/)
        .optional(),
      oid: z.string().uuid().optional(),
    })
    .strict()
    .parse(input);
  if (!rateLimit("passes:" + ctx.user.id, 60, 60000).ok) throw Error("Limit");
  const { data, error } = await createAdminClient().rpc(op==="receipt"?"receipt_info":"point_staff", {
    t: ctx.tenant.id,
    actor: ctx.user.id,
    branch: null,
    op,
    pass: pass ?? null,
    oid: oid ?? null,
    settings: {},
  });
  if (error) throw Error("Kode tidak berlaku");
  return data;
}
export async function savePoints(form: FormData) {
  const ctx = await requireWritableTenantAdmin();
  const n = z.coerce.number().int().positive();
  const input = z
    .discriminatedUnion("op", [
      z.object({
        op: z.literal("config"),
        rate: n.max(100000000),
        enabled: z.literal("on").optional(),
      }),
      z.object({
        op: z.literal("add"),
        title: z.string().trim().min(2).max(80),
        cost: n.max(10000000),
      }),
      z.object({ op: z.literal("remove"), id: z.string().uuid() }),
    ])
    .safeParse(Object.fromEntries(form));
  if (!input.success) redirect("/points?kind=error&notif=Periksa+isian");
  const { op, ...settings } = input.data;
  const { error } = await createAdminClient().rpc("point_staff", {
    t: ctx.tenant.id,
    actor: ctx.user.id,
    branch: null,
    op,
    oid: null,
    pass: null,
    settings: { ...settings, enabled: form.has("enabled") },
  });
  redirect(
    error
      ? "/points?kind=error&notif=Gagal+menyimpan"
      : "/points?kind=success&notif=Tersimpan",
  );
}
