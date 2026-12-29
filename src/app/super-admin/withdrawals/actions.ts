"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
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
  INSUFFICIENT_BALANCE: "Saldo berubah. Periksa kembali sebelum mentransfer.",
  DUPLICATE_REFERENCE: "Referensi bank sudah digunakan. Jangan transfer ulang.",
  CHECK_BANK: "Konfirmasikan hasil transfer di bank terlebih dahulu.",
  INVALID_PROOF: "Bukti transfer tidak dapat dibaca.",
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

    let receipt: string | null = null;
    if (parsed.data.action === "paid") {
      const proof=formData.get("proof");
      if(!(proof instanceof File)||!proof.size||proof.size>4*1024*1024)
        fail("Pilih bukti transfer JPG atau PNG hingga 4 MB.");
      try {
        const img=sharp(Buffer.from(await proof.arrayBuffer()),{limitInputPixels:24000000});
        const metadata=await img.metadata();
        if(!["jpeg","png"].includes(metadata.format??"") || (metadata.pages??1)>1) throw Error();
        const bytes=await img.rotate().resize(1800,1800,{fit:"inside",withoutEnlargement:true}).jpeg({quality:85}).toBuffer();
        if(bytes.length>1572864) throw Error();
        receipt=bytes.toString("base64");
      }catch{
        fail("Gunakan gambar JPG atau PNG yang jelas dan lebih kecil.");
      }
    }
    const admin = createAdminClient();
    const { error } = await admin.rpc("review_withdrawal", {
      p_withdrawal_id: parsed.data.withdrawalId,
      p_actor_user_id: session.user.id,
      p_action: parsed.data.action,
      p_note: parsed.data.note ?? null,
      p_payout_reference: parsed.data.payoutReference ?? null,
      p_receipt: receipt,
      p_confirmed: formData.get("confirmed")==="on",
    });
    if (error) {
      const message = Object.entries(RPC_ERRORS).find(([code]) => error.message.includes(code))?.[1];
      if(error.code==="23505") fail(RPC_ERRORS.DUPLICATE_REFERENCE);
      fail(message ?? "Periksa status dan mutasi bank sebelum mencoba lagi. Jangan transfer ulang.");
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
    fail("Periksa status dan mutasi bank sebelum mencoba lagi. Jangan transfer ulang.");
  }
}
