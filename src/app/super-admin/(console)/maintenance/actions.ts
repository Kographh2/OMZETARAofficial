"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const path = "/super-admin/maintenance";
const toggle = z
  .array(z.literal("on"))
  .max(1)
  .transform((values) => values.length === 1);
const revision = z.string().uuid();
const input = z.object({
  web: toggle,
  app: toggle,
  status: z.enum(["scheduled", "working", "checking"]),
  message: z.string().max(350).trim(),
  expected: revision,
});

export async function configureMaintenance(form: FormData) {
  const session = await requireSuperAdmin();
  const parsed = input.safeParse({
    web: form.getAll("web"),
    app: form.getAll("app"),
    status: form.get("status"),
    message: form.get("message"),
    expected: form.get("revision"),
  });
  if (!parsed.success) redirect(path + "?result=invalid");

  const values = parsed.data;
  let result = "failed";
  try {
    const { data, error } = await createAdminClient().rpc(
      "configure_maintenance",
      {
        p_actor: session.user.id,
        p_web: values.web,
        p_app: values.app,
        p_status: values.status,
        p_message: values.message,
        p_expected: values.expected,
      },
    );
    if (error) {
      if (error.message.includes("CHECK_REQUIRED")) result = "check";
      if (
        error.code === "40001" ||
        /stale|revision|conflict/i.test(error.message)
      ) {
        result = "stale";
      }
    } else if (revision.safeParse(data).success && data !== values.expected) {
      result = data;
    }
  } catch {
    // A transport failure can leave the commit outcome unknown.
    result = "failed";
  }

  revalidatePath("/status");
  revalidatePath(path);
  revalidatePath("/super-admin/settings");
  revalidatePath("/maintenance");
  redirect(path + "?result=" + encodeURIComponent(result));
}

export async function publishNews(form: FormData) {
  const session = await requireSuperAdmin();
  const news = z
    .object({
      title: z.string().trim().min(1).max(100),
      body: z.string().trim().min(1).max(700),
    })
    .safeParse({ title: form.get("title"), body: form.get("body") });
  if (!news.success) redirect(path + "?result=news-invalid");
  let ok = false;
  try {
    const { data, error } = await createAdminClient().rpc(
      "publish_status_news",
      {
        p_actor: session.user.id,
        p_title: news.data.title,
        p_body: news.data.body,
      },
    );
    ok = !error && revision.safeParse(data).success;
  } catch {
    ok = false;
  }
  revalidatePath("/status");
  redirect(path + "?result=" + (ok ? "published" : "failed"));
}
