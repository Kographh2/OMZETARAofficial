"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { operation } from "@/lib/operations";
import { normalizeReportRange } from "@/lib/reports";

export async function saveOperation(form: FormData) {
  const context = await requireTenantAdmin();
  const range = normalizeReportRange(String(form.get("from")), String(form.get("to")));
  const query = new URLSearchParams({ from: range.from, to: range.to });
  const input = operation.safeParse(Object.fromEntries(form));
  let result = "invalid";
  if (context.access.canWrite && input.success) {
    const { op, ...d } = input.data;
    const { error } = await createAdminClient().rpc("record_operation", {
      t: context.tenant.id, actor: context.user.id, op, d,
    });
    result = error ? error.code === "23505" ? "duplicate" : "failed" : "saved";
    if (!error) {
      revalidatePath("/operasional");
      if (input.data.op === "expense" && (input.data.date < range.from || input.data.date > range.to)) {
        query.set("from", input.data.date);
        query.set("to", input.data.date);
      }
    }
  }
  query.set("result", result);
  redirect("/operasional?" + query);
}
