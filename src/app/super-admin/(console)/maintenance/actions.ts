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

  revalidatePath(path);
  revalidatePath("/super-admin/settings");
  revalidatePath("/maintenance");
  redirect(path + "?result=" + encodeURIComponent(result));
}
