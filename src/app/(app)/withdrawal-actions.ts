"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { requireWritableTenantAdmin } from "@/lib/tenant";
import { firstIssue, withdrawalRequestSchema } from "@/lib/validation";

function fail(message: string): never {
  redirect(`/finance/withdrawals?notif=${encodeURIComponent(message)}&kind=error`);
}

function success(message: string): never {
  redirect(`/finance/withdrawals?notif=${encodeURIComponent(message)}&kind=success`);
}

const RPC_ERRORS: Record<string, string> = {
  MIN_WITHDRAWAL: "Minimum penarikan Rp50.000.",
  INSUFFICIENT_BALANCE: "Saldo tercatat tidak mencukupi setelah memperhitungkan penarikan yang masih diproses.",
  INVALID_ACCOUNT_NUMBER: "Nomor rekening harus 4-32 digit angka.",
  INVALID_AMOUNT: "Nominal penarikan tidak valid.",
  TENANT_NOT_WRITABLE: "Toko sedang tidak dapat mengajukan penarikan.",
};

export async function requestWithdrawalAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = withdrawalRequestSchema.safeParse({
      amountIdr: formData.get("amountIdr"),
      bankName: formData.get("bankName"),
      accountNumber: formData.get("accountNumber"),
      accountHolder: formData.get("accountHolder"),
      idempotencyKey: formData.get("idempotencyKey"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    const admin = createAdminClient();
    const { error } = await admin.rpc("request_withdrawal", {
      p_tenant_id: context.tenant.id,
      p_actor_user_id: context.user.id,
      p_amount_idr: parsed.data.amountIdr,
      p_bank_name: parsed.data.bankName,
      p_account_number: parsed.data.accountNumber,
      p_account_holder: parsed.data.accountHolder,
      p_idempotency_key: parsed.data.idempotencyKey,
    });

    if (error) {
      const message = Object.entries(RPC_ERRORS).find(([code]) => error.message.includes(code))?.[1];
      console.error("[withdrawal] request gagal:", error.message);
      fail(message ?? "Pengajuan penarikan gagal disimpan.");
    }

    revalidatePath("/finance");
    revalidatePath("/finance/withdrawals");
    success("Pengajuan penarikan diterima. Target proses H+1 hari kerja.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[withdrawal] gagal:", error instanceof Error ? error.message : "unknown");
    fail("Pengajuan penarikan gagal disimpan.");
  }
}
