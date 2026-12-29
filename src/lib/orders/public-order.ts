import {banks,checkout} from "@/lib/payments/billing";
import "server-only";
import {deviceHash} from "@/lib/points";
import {publicPaymentRestriction} from "@/lib/holiday-settlement";
import { createAdminClient } from "@/lib/supabase/server";
import { getPublicStore } from "@/lib/storefront";
import { getPaymentAvailability } from "@/lib/payments";
import { logBinderPayFailure, prepareCashPayment, prepareQrisPayment } from "@/lib/payments/qris";
import { checkCashLocation } from "@/lib/geo";
import { createCashConfirmationToken } from "@/lib/cash-token";
import { checkOfflineQueueAge, type OfflineQueueRejection } from "@/lib/offline/age";
import { publicOrderSchema } from "@/lib/validation";

export type RpcOrderResult = {
  order_id: string;
  order_number: string;
  public_token: string;
  total_idr: number;
  paid: boolean;
  replayed: boolean;
};

export type PublicOrderResult =
  | {
      ok: true;
      order: RpcOrderResult;
      paymentWarning: string | null;
      offline: boolean;
      cashToken: string | null;
      counterQris?: boolean;
      va?:boolean;
    }
  | { ok: false; error: string; code?: OfflineQueueRejection };

export const OFFLINE_ORDER_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const ERROR_MESSAGES: Record<string, string> = {
  ORDERING_DISABLED: "Toko sedang tidak menerima pesanan saat ini.",
  LICENSE_INACTIVE: "Toko belum aktif untuk menerima pesanan.",
  TENANT_NOT_ACTIVE: "Toko sedang tidak menerima pesanan.",
  TENANT_NOT_WRITABLE: "Toko sedang tidak menerima pesanan.",
  MIN_ORDER_NOT_MET: "Total pesanan belum memenuhi minimum pesanan.",
  PRODUCT_UNAVAILABLE: "Salah satu produk sudah tidak tersedia. Muat ulang halaman.",
  INVALID_OPTION: "Pilihan produk tidak valid. Muat ulang halaman.",
  INVALID_QUANTITY: "Jumlah item tidak valid.",
  DISCOUNT_NOT_ALLOWED: "Diskon tidak dapat digunakan pada pesanan mandiri.",
  INVALID_ORDER_TYPE: "Jenis pesanan tidak tersedia.",
  ORDER_TYPE_DISABLED: "Jenis pesanan ini sedang tidak tersedia.",
};

function mapError(message: string | undefined): string {
  if (!message) return "Pesanan belum dapat dibuat. Coba lagi.";
  for (const [code, text] of Object.entries(ERROR_MESSAGES)) {
    if (message.includes(code)) return text;
  }
  if (message.includes("REQUIRED_OPTION_MISSING")) return "Pilihan wajib produk belum lengkap.";
  console.error("[public-order] rpc gagal:", message);
  return "Pesanan belum dapat dibuat. Coba lagi.";
}

/**
 * Server-authoritative public order creation. Offline queues only ever carry
 * cash orders; the server still recomputes every price and validates the store
 * geofence before accepting anything.
 */
export async function submitPublicOrder(input: {
  slug: string;
  payload: unknown;
}): Promise<PublicOrderResult> {
  const parsed = publicOrderSchema.safeParse(input.payload);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid",
      error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid.",
    };
  }

  const offline = Boolean(parsed.data.offlineQueuedAt);
  if (offline) {
    const age = checkOfflineQueueAge(
      parsed.data.offlineQueuedAt as string,
      OFFLINE_ORDER_MAX_AGE_MS,
    );
    if (age === "expired") {
      return {
        ok: false,
        code: "expired",
        error: "Pesanan offline sudah kedaluwarsa. Silakan buat pesanan baru.",
      };
    }
    if (age === "invalid") {
      return {
        ok: false,
        code: "invalid",
        error: "Waktu pesanan offline tidak valid.",
      };
    }
    if (parsed.data.paymentMethod !== "cash") {
      return {
        ok: false,
        code: "invalid",
        error: "QRIS tidak tersedia saat offline. Gunakan pembayaran tunai.",
      };
    }
  }

  const storeResult = await getPublicStore(input.slug);
  if (storeResult.status !== "ok") {
    return { ok: false, error: storeResult.reason };
  }
  const store = storeResult.store;
  if (!store.orderingOpen) {
    return { ok: false, error: store.closedReason ?? "Toko sedang tutup." };
  }

  const va=banks.safeParse(parsed.data.paymentMethod).success;
  if(va&&!store.vaAvailable)return {ok:false,error:"Virtual Account belum aktif untuk toko ini."};
  const restriction=publicPaymentRestriction(parsed.data.paymentMethod);
  if(restriction)return {ok:false,code:"invalid",error:restriction};
  if (!va && parsed.data.paymentMethod !== "cash" && (!store.qrisAvailable||!getPaymentAvailability().enabled)) {
    return { ok: false, error: "QRIS belum aktif. Pilih pembayaran tunai." };
  }
  if (parsed.data.paymentMethod === "cash") {
    if (!store.settings.cash_orders_enabled) {
      return { ok: false, error: "Pembayaran tunai online sedang dinonaktifkan." };
    }
    const locationCheck = checkCashLocation(
      {
        latitude: store.settings.store_latitude,
        longitude: store.settings.store_longitude,
      },
      store.settings.cash_geofence_radius_m,
      parsed.data.location,
      Date.now(),
      offline ? OFFLINE_ORDER_MAX_AGE_MS : undefined,
    );
    if (!locationCheck.ok) {
      return { ok: false, error: locationCheck.reason ?? "Lokasi belum terverifikasi." };
    }
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("customer_checkout", {
    p_tenant: store.tenant.id,
    p_input: parsed.data,
    p_device: await deviceHash(store.tenant.id),
    p_counter: parsed.data.paymentMethod==="counter_qris",
  });

  if (error || !data) {
    return { ok: false, error: mapError(error?.message) };
  }

  const order = data as RpcOrderResult;
  // Hanya kasir yang boleh menyiapkan QRIS untuk pesanan bayar di tempat.
  if(parsed.data.paymentMethod==="counter_qris"){
    return {ok:true,order,paymentWarning:null,offline:false,cashToken:null,counterQris:true};
  }
  let paymentWarning: string | null = null;
  let cashToken: string | null = null;
  try {
    if (parsed.data.paymentMethod === "cash") {
      const prepared = await prepareCashPayment({
        tenantId: store.tenant.id,
        orderId: order.order_id,
        amountIdr: Number(order.total_idr),
        source: "self_order",
      });
      if (!prepared.alreadyPaid) {
        const created = await createCashConfirmationToken(admin, {
          tenantId: store.tenant.id,
          orderId: order.order_id,
          paymentId: prepared.paymentId,
        });
        cashToken = created?.token ?? null;
        if (!created) {
          paymentWarning =
            "Pesanan dibuat, tetapi QR konfirmasi tunai gagal dibuat. Tunjukkan halaman ini ke kasir atau buka ulang tautan status.";
        }
      }
    } else if(va){
       await checkout(admin,store.tenant.id,null,null,order.order_id,parsed.data.paymentMethod,Number(order.total_idr))
    } else {
      await prepareQrisPayment({
        tenantId: store.tenant.id,
        orderId: order.order_id,
        amountIdr: Number(order.total_idr),
        source: "self_order",
      });
    }
  } catch (paymentError) {
    logBinderPayFailure("[public-order] pembayaran gagal disiapkan", paymentError);
    paymentWarning =
      parsed.data.paymentMethod === "cash"
        ? "Pesanan dibuat, tetapi data pembayaran tunai gagal disiapkan. Tunjukkan halaman ini ke kasir."
        : va?"VA belum tersedia. Periksa pesanan dengan kasir sebelum membayar.": "Pesanan dibuat, tetapi QRIS gagal disiapkan. Tunjukkan halaman ini ke kasir atau hubungi toko.";
  }

  if (offline && parsed.data.offlineQueuedAt) {
    const { error: offlineError } = await admin
      .from("orders")
      .update({ offline_created_at: parsed.data.offlineQueuedAt })
      .eq("id", order.order_id)
      .eq("tenant_id", store.tenant.id);
    if (offlineError) {
      console.warn("[public-order] offline_created_at gagal disimpan:", offlineError.message);
    }
  }

  return { ok: true, order, paymentWarning, offline, cashToken, va };
}
