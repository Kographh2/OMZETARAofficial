"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { firstIssue, withdrawalReviewSchema } from "@/lib/validation";

function fail(message: string): never {
  redirect(`/super-admin/withdrawals?notif=${encodeURIComponent(message)}&kind=error`);
}

function success(message: string): never {
  redirect(`/super-admin/withdrawals?notif=${encodeURIComponent(message)}&kind=success`);
}

const RPC_ERRORS: Record<string, string> = {
  WITHDRAWAL_NOT_FOUND: "Pengajuan penarikan tidak ditemukan.",
  INVALID_STATUS: "Status penarikan tidak mendukung tindakan ini.",
  REASON_REQUIRED: "Alasan penolakan wajib diisi.",
  ACTOR_NOT_PLATFORM_ADMIN: "Hanya admin platform yang dapat meninjau penarikan.",
};

export async function reviewWithdrawalAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSuperAdmin();
    const parsed = withdrawalReviewSchema.safeParse({
      withdrawalId: formData.get("withdrawalId"),
      action: formData.get("action"),
      note: formData.get("note"),
      payoutReference: formData.get("payoutReference"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));
    if (parsed.data.action === "reject" && !parsed.data.note) {
      fail("Alasan penolakan wajib diisi.");
    }

    const admin = createAdminClient();
    const { error } = await admin.rpc("review_withdrawal", {
      p_withdrawal_id: parsed.data.withdrawalId,
      p_actor_user_id: session.user.id,
      p_action: parsed.data.action,
      p_note: parsed.data.note ?? null,
      p_payout_reference: parsed.data.payoutReference ?? null,
    });
    if (error) {
      const message = Object.entries(RPC_ERRORS).find(([code]) => error.message.includes(code))?.[1];
      console.error("[withdrawal] review gagal:", error.message);
      fail(message ?? "Peninjauan penarikan gagal disimpan.");
    }

    revalidatePath("/super-admin/withdrawals");
    revalidatePath("/super-admin/finance");
    revalidatePath("/finance");
    revalidatePath("/finance/withdrawals");
    const message =
      parsed.data.action === "approve"
        ? "Penarikan disetujui."
        : parsed.data.action === "reject"
          ? "Penarikan ditolak."
          : parsed.data.action === "processing"
            ? "Penarikan ditandai sedang diproses."
            : "Penarikan ditandai sudah dibayar dan tercatat sebagai pengeluaran toko.";
    success(message);
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[withdrawal] review gagal:", error instanceof Error ? error.message : "unknown");
    fail("Peninjauan penarikan gagal disimpan.");
  }
}
