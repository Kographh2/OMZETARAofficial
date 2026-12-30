"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";
import { leadSchema } from "@/lib/outreach/content";
import { details, senderSchema, transport } from "@/lib/outreach/server";
import { manualLetter } from "@/lib/outreach/manual";
const path = "/super-admin/prospek";
export async function readDraft(id: string) {
  const { user } = await requireSuperAdmin();
  if (
    !z.string().uuid().safeParse(id).success ||
    !rateLimit("draft:" + user.id, 30, 60000).ok
  )
    return null;
  const [lead, config] = await Promise.all([
    createAdminClient().rpc("manual_outreach", {
      actor: user.id,
      contact: id,
      record_sent: false,
    }),
    details(),
  ]);
  if (!lead.data || !config) return null;
  return manualLetter(lead.data, config, getAppUrl());
}

export async function recordManual(f: FormData) {
  const { user } = await requireSuperAdmin();
  const contact = z.string().uuid().safeParse(f.get("id"));
  if (!contact.success || f.get("sent") !== "yes")
    redirect(path + "?result=invalid");
  const { data, error } = await createAdminClient().rpc("manual_outreach", {
    actor: user.id,
    contact: contact.data,
    record_sent: true,
  });
  redirect(
    path +
      "?result=" +
      (error ? "error" : data?.recorded ? "manual" : "unchanged"),
  );
}
export async function manage(f: FormData) {
  const { user } = await requireSuperAdmin();
  const op = z
    .enum(["sender", "add", "consent", "stop", "send"])
    .safeParse(f.get("op"));
  if (!op.success || !rateLimit("prospects:" + user.id, 40, 60000).ok)
    redirect(path + "?result=invalid");
  const action = op.data;
  let p: unknown;
  try {
    switch (action) {
      case "sender": {
        const sender = senderSchema.parse({
          host: f.get("host"),
          sender: f.get("sender"),
          credentials: {
            port: Number(f.get("port")),
            user: f.get("user"),
            password: f.get("password"),
          },
        });
        if (!rateLimit("smtp:" + user.id, 4, 60000).ok) throw Error();
        await transport(sender).verify();
        p = sender;
        break;
      }
      case "add":
        p = leadSchema.parse(Object.fromEntries(f));
        break;
      case "consent":
        p = z
          .object({
            id: z.string().uuid(),
            evidence: z.string().trim().min(8).max(300),
            permission: z.literal("on"),
          })
          .parse(Object.fromEntries(f));
        break;
      case "stop":
        p = { id: z.string().uuid().parse(f.get("id")) };
        break;
      case "send": {
        const base = new URL(getAppUrl());
        if (
          base.protocol !== "https:" ||
          !(await details()) ||
          f.get("confirm") !== "on"
        )
          throw Error();
        p = {
          base: base.origin,
          ids: z.array(z.string().uuid()).min(1).max(20).parse(f.getAll("ids")),
        };
        break;
      }
    }
  } catch {
    redirect(path + "?result=" + (action === "sender" ? "smtp" : "invalid"));
  }
  const { data, error } = await createAdminClient().rpc("manage_outreach", {
    actor: user.id,
    op: action,
    p,
  });
  if (action === "add" && !error && data) redirect(path + "?result=add#kontak");
  redirect(
    path +
      "?result=" +
      (error ? "error" : !data ? "unchanged" : action) +
      "&count=" +
      (Number(data) || 0),
  );
}
