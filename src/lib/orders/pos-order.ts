import "server-only";
import { merchantAccess,banks,checkout } from "@/lib/payments/billing";
import { getPaymentAvailability } from "@/lib/payments";
import { logBinderPayFailure, prepareQrisPayment } from "@/lib/payments/qris";
import { checkOfflineQueueAge, type OfflineQueueRejection } from "@/lib/offline/age";
import { createAdminClient } from "@/lib/supabase/server";
import type { PosOrderInput, TenantContext } from "@/lib/types";

export type RpcOrderResult = {
  order_id: string;
  order_number: string;
  public_token: string;
  total_idr: number;
  paid: boolean;
  replayed: boolean;
};

export type PosOrderSubmitResult =
  | {
      ok: true;
      order: RpcOrderResult;
      warning: string | null;
      offline: boolean;
    }
  | { ok: false; error: string; code?: OfflineQueueRejection };

export const POS_OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const RPC_ERRORS: Record<string, string> = {
  PRODUCT_UNAVAILABLE: "Salah satu produk tidak tersedia. Muat ulang halaman.",
  INVALID_OPTION: "Pilihan produk tidak valid. Muat ulang halaman.",
  REQUIRED_OPTION_MISSING: "Pilihan wajib produk belum lengkap.",
  MIN_ORDER_NOT_MET: "Total pesanan belum memenuhi minimum pesanan toko.",
  LICENSE_INACTIVE: "Lisensi toko tidak aktif untuk transaksi baru.",
  TENANT_NOT_WRITABLE: "Toko sedang tidak dapat menerima transaksi.",
  DISCOUNT_NOT_ALLOWED: "Akun kasir tidak diizinkan memberi diskon.",
  BRANCH_NOT_FOUND: "Cabang tidak ditemukan atau nonaktif.",
  ACTOR_NOT_MEMBER: "Sesi Anda tidak valid untuk toko ini. Masuk ulang.",
  INVALID_QUANTITY: "Jumlah item tidak valid.",
};

function rpcMessage(error: { message?: string } | null): string {
  const raw = error?.message ?? "Transaksi gagal.";
  for (const [code, message] of Object.entries(RPC_ERRORS)) {
    if (raw.includes(code)) return message;
  }
  if (raw.includes("REQUIRED_OPTION_MISSING")) return "Pilihan wajib produk belum lengkap.";
  console.error("[order] rpc gagal:", raw);
  return "Transaksi gagal diproses. Coba lagi tanpa mengulang pembayaran.";
}

/**
 * Server-authoritative POS order creation shared by the normal form action and
 * the offline replay endpoint. Quantities, prices, discounts, role rules, and
 * tenant/license status are all revalidated by the create_order RPC.
 */
export async function submitPosOrder(
  context: TenantContext,
  data: PosOrderInput,
  options: { offlineQueuedAt?: string } = {},
): Promise<PosOrderSubmitResult> {
  const offlineQueuedAt = options.offlineQueuedAt;
  if (offlineQueuedAt) {
    const age = checkOfflineQueueAge(offlineQueuedAt, POS_OFFLINE_MAX_AGE_MS);
    if (age === "expired") {
      return {
        ok: false,
        code: "expired",
        error: "Transaksi offline sudah kedaluwarsa. Buat transaksi baru.",
      };
    }
    if (age === "invalid") {
      return {
        ok: false,
        code: "invalid",
        error: "Waktu transaksi offline tidak valid.",
      };
    }
    if (data.payment.method !== "cash") {
      return {
        ok: false,
        code: "invalid",
        error: "Saat offline hanya transaksi tunai yang dapat disimpan.",
      };
    }
  }
  const va=banks.safeParse(data.payment.method)
  if(va.success&&(!data.branchId||!(await merchantAccess(createAdminClient(),context.tenant.id,data.branchId))?.va))return {ok:false,error:"Virtual Account tidak tersedia untuk cabang ini."}
  if (data.payment.method === "qris" && (!getPaymentAvailability().enabled || !data.branchId || !(await merchantAccess(createAdminClient(),context.tenant.id,data.branchId))?.qris)) {
    return { ok: false, error: "QRIS belum aktif. Gunakan tunai atau bayar belakangan." };
  }

  const admin = createAdminClient();
  const { data: result, error } = await admin.rpc("create_order", {
    p_tenant_id: context.tenant.id,
    p_branch_id: data.branchId ?? null,
    p_source: "pos",
    p_order_type: data.orderType,
    p_customer_name: data.customerName ?? null,
    p_customer_contact: data.customerContact ?? null,
    p_notes: data.notes ?? null,
    p_items: data.items,
    p_discount: data.discount ?? null,
    p_actor_user_id: context.user.id,
    p_actor_role: context.membership.role,
    p_idempotency_key: data.idempotencyKey,
    p_payment_method: va.success||data.payment.method === "qris" ? null : data.payment.method,
    p_payment_provider: null,
    p_payment_reference: null,
  });

  if (error || !result) {
    return { ok: false, error: rpcMessage(error) };
  }
  const order = result as RpcOrderResult;
  let warning: string | null = null;

  if(va.success&&data.branchId&&!order.paid){
    try{
      const {data:verified}=await admin.from("orders").select("total_idr").eq("tenant_id",context.tenant.id).eq("branch_id",data.branchId).eq("source","pos").eq("id",order.order_id).single()
      if(!verified)throw Error("ORDER_SCOPE")
      await checkout(admin,context.tenant.id,null,null,order.order_id,va.data,Number(verified.total_idr),data.branchId)
    }catch{warning="Pesanan tersimpan. VA belum dapat diterbitkan. Periksa status sebelum membayar."}
  }
  if (data.payment.method === "qris" && !order.paid) {
    try {
      await prepareQrisPayment({
        tenantId: context.tenant.id,
        orderId: order.order_id,
        amountIdr: Number(order.total_idr),
        source: "pos",
      });
    } catch (intentError) {
      logBinderPayFailure("[order] QRIS gagal disiapkan", intentError);
      warning =
        "Pesanan dibuat, tetapi QRIS gagal disiapkan. Periksa konfigurasi BinderPay atau coba lagi dari halaman pesanan.";
    }
  }

  if (offlineQueuedAt) {
    const { error: offlineError } = await admin
      .from("orders")
      .update({ offline_created_at: offlineQueuedAt })
      .eq("id", order.order_id)
      .eq("tenant_id", context.tenant.id);
    if (offlineError) {
      console.warn("[order] offline_created_at gagal disimpan:", offlineError.message);
    }
  }

  return { ok: true, order, warning, offline: Boolean(offlineQueuedAt) };
}
