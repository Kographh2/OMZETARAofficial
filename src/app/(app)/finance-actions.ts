"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { requireWritableTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import { expenseSchema, firstIssue, incomeSchema, reversalSchema } from "@/lib/validation";

function fail(message: string): never {
  redirect(`/finance?notif=${encodeURIComponent(message)}&kind=error`);
}
function success(message: string): never {
  redirect(`/finance?notif=${encodeURIComponent(message)}&kind=success`);
}

export async function recordFinanceAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const entryType = formData.get("entryType") === "income" ? "income" : "expense";
    const schema = entryType === "income" ? incomeSchema : expenseSchema;
    const parsed = schema.safeParse({
      category: formData.get("category"),
      amountIdr: formData.get("amountIdr"),
      description: formData.get("description"),
      entryDate: entryType === "expense" ? formData.get("entryDate") || undefined : undefined,
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    const admin = createAdminClient();
    const { error } = await admin.rpc("record_tenant_finance", {
      p_tenant_id: context.tenant.id,
      p_actor_user_id: context.user.id,
      p_entry_type: entryType,
      p_category: parsed.data.category,
      p_amount_idr: parsed.data.amountIdr,
      p_description: parsed.data.description ?? null,
      p_entry_date:
        entryType === "expense" && "entryDate" in parsed.data
          ? parsed.data.entryDate ?? null
          : null,
      p_idempotency_key: `${entryType}:${context.tenant.id}:${crypto.randomUUID()}`,
    });
    if (error) {
      console.error("[finance] record gagal:", error.message);
      fail("Catatan keuangan gagal disimpan.");
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "finance.recorded",
      targetType: "tenant_finance",
      metadata: { entry_type: entryType, category: parsed.data.category, amount_idr: parsed.data.amountIdr },
    });
    revalidatePath("/finance");
    revalidatePath("/reports");
    success(entryType === "income" ? "Pemasukan dicatat." : "Pengeluaran dicatat.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[finance] gagal:", error instanceof Error ? error.message : "unknown");
    fail("Catatan keuangan gagal disimpan.");
  }
}

export async function reverseFinanceAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = reversalSchema.safeParse({
      entryId: formData.get("entryId"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    const admin = createAdminClient();
    const { error } = await admin.rpc("reverse_tenant_finance", {
      p_tenant_id: context.tenant.id,
      p_actor_user_id: context.user.id,
      p_entry_id: parsed.data.entryId,
      p_reason: parsed.data.reason,
    });
    if (error) {
      const message = error.message.includes("CANNOT_REVERSE_REVERSAL")
        ? "Entri koreksi tidak dapat dikoreksi ulang."
        : error.message.includes("ENTRY_NOT_FOUND")
          ? "Entri tidak ditemukan."
          : "Koreksi gagal disimpan.";
      fail(message);
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "finance.reversed",
      targetType: "tenant_finance_entry",
      targetId: parsed.data.entryId,
      reason: parsed.data.reason,
    });
    revalidatePath("/finance");
    revalidatePath("/reports");
    success("Entri dikoreksi. Saldo mengikuti koreksi.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[finance] reverse gagal:", error instanceof Error ? error.message : "unknown");
    fail("Koreksi gagal disimpan.");
  }
}
