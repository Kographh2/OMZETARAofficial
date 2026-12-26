"use server";
import { settlementCalendar } from "@/lib/holiday-settlement";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getPaymentAvailability } from "@/lib/payments";
import { logBinderPayFailure, prepareQrisPayment } from "@/lib/payments/qris";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { requireWritableTenant } from "@/lib/tenant";
import { firstIssue, orderStatusSchema, posOrderSchema } from "@/lib/validation";
import { canTransitionOrder } from "@/lib/orders/status";
import { submitPosOrder, type PosOrderSubmitResult } from "@/lib/orders/pos-order";
import type { OrderStatus } from "@/lib/types";

const retryQrisSchema = z.object({
  orderId: z.string().uuid(),
});

function parsePayload(formData: FormData): unknown {
  const raw = formData.get("payload");
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function createPosOrderAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenant();
  const parsed = posOrderSchema.safeParse(parsePayload(formData));
  if (!parsed.success) {
    redirect(`/pos?notif=${encodeURIComponent(firstIssue(parsed.error))}&kind=error`);
  }

  const data = parsed.data;
  const result = await submitPosOrder(context, data);
  if (!result.ok) {
    redirect(`/pos?notif=${encodeURIComponent(result.error)}&kind=error`);
  }
  const order = result.order;

  if (result.warning) {
    revalidatePath("/dashboard");
    revalidatePath("/orders");
    redirect(
      `/orders/${order.order_id}?display=1&notif=${encodeURIComponent(result.warning)}&kind=error`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  const message = order.replayed
    ? `Pesanan ${order.order_number} sudah tercatat sebelumnya. Periksa detail pesanan.`
    : data.payment.method === "cash"
      ? `Pembayaran tunai tercatat. Pesanan ${order.order_number}.`
      : data.payment.method === "qris"
        ? `Pesanan ${order.order_number} dibuat. Minta pelanggan memindai QRIS.`
        : `Pesanan ${order.order_number} dibuat.`;
  redirect(`/orders/${order.order_id}?display=1&notif=${encodeURIComponent(message)}&kind=success`);
}

/**
 * Replays one queued offline POS transaction. Requires the authenticated
 * cashier session, recomputes everything server-side, and never creates a
 * QRIS payment from an offline queue.
 */
export async function syncPosOrderAction(input: {
  payload: unknown;
  offlineQueuedAt: string;
}): Promise<PosOrderSubmitResult> {
  try {
    const context = await requireWritableTenant();
    const parsed = posOrderSchema.safeParse(input.payload);
    if (!parsed.success) {
      return { ok: false, code: "invalid", error: firstIssue(parsed.error) };
    }
    const queuedAt = new Date(input.offlineQueuedAt);
    if (!Number.isFinite(queuedAt.getTime())) {
      return { ok: false, code: "invalid", error: "Waktu transaksi offline tidak valid." };
    }

    const result = await submitPosOrder(context, parsed.data, {
      offlineQueuedAt: queuedAt.toISOString(),
    });
    if (result.ok) {
      revalidatePath("/dashboard");
      revalidatePath("/orders");
      revalidatePath("/inventory");
      revalidatePath("/finance");
    }
    return result;
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[order] sync offline gagal:", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: "Sinkronisasi transaksi offline gagal. Coba lagi." };
  }
}

export async function prepareOrderQrisAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenant();
  const parsed = retryQrisSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) {
    redirect("/orders?notif=ID+pesanan+tidak+valid.&kind=error");
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, source, status, total_idr, paid_at, created_at")
    .eq("id", parsed.data.orderId)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!order) {
    redirect("/orders?notif=Pesanan+tidak+ditemukan.&kind=error");
  }
  const orderPath = `/orders/${order.id}`;
  if (order.paid_at) {
    redirect(`${orderPath}?notif=Pesanan+sudah+lunas.&kind=success`);
  }
  if (order.status === "cancelled") {
    redirect(`${orderPath}?notif=Pesanan+sudah+dibatalkan.&kind=error`);
  }
  if (!getPaymentAvailability().enabled) {
    redirect(`${orderPath}?notif=QRIS+belum+aktif.&kind=error`);
  }

  let counterOnly=false;
  if(order.source==="self_order"){
    const {data:marker,error}=await admin.from("counter_orders").select("order_id").eq("tenant_id",context.tenant.id).eq("order_id",order.id).maybeSingle();
    if(error)redirect(orderPath+"?kind=error&notif=Gagal+memeriksa+pesanan");
    if(marker){
      const {data:staff}=await admin.from("staff_profiles").select("branch_id").eq("tenant_id",context.tenant.id).eq("user_id",context.user.id).maybeSingle();
      const match=await admin.rpc("match_counter_order",{t:context.tenant.id,actor:context.user.id,branch:staff?.branch_id??null,num:String(formData.get("matchNumber")??"").trim().toUpperCase(),op:"match",expected:order.id});
      if(match.error||!match.data||!settlementCalendar().paused)redirect(orderPath+"?kind=error&notif=Periksa+nomor+pesanan+dan+periode+QRIS");
      counterOnly=true;
    }
  }
  let result: Awaited<ReturnType<typeof prepareQrisPayment>>;
  try {
    result = await prepareQrisPayment({
      tenantId: context.tenant.id,
      orderId: order.id,
      amountIdr: Number(order.total_idr),
      source: order.source === "self_order" ? "self_order" : "pos",
      counterOnly,
    });
  } catch (error) {
      logBinderPayFailure("[order] QRIS ulang", error);
      redirect(
        `${orderPath}?notif=${encodeURIComponent(
          "QRIS gagal disiapkan. Periksa konfigurasi BinderPay lalu coba lagi.",
        )}&kind=error`,
      );
    }

  revalidatePath(orderPath);
  revalidatePath("/orders");
  if (result.alreadyPaid) {
    redirect(`${orderPath}?notif=Pembayaran+QRIS+sudah+lunas.&kind=success`);
  }
  redirect(
    `${orderPath}?display=1&notif=${encodeURIComponent(
      "QRIS diperbarui. Minta pelanggan memindai kode pada layar.",
    )}&kind=success`,
  );
}

export async function changeOrderStatusAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenant();
  const parsed = orderStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    status: formData.get("status"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    const id = String(formData.get("orderId") ?? "");
    redirect(`/orders/${id}?notif=${encodeURIComponent(firstIssue(parsed.error))}&kind=error`);
  }

  const supabase = await createServerSupabase();
  const { data: order } = await supabase
    .from("orders")
    .select("id, status")
    .eq("id", parsed.data.orderId)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!order) redirect("/orders?notif=Pesanan+tidak+ditemukan.&kind=error");

  if (!canTransitionOrder(order.status as OrderStatus, parsed.data.status as OrderStatus, context.membership.role)) {
    redirect(`/orders/${order.id}?notif=Perubahan+status+tidak+diizinkan.&kind=error`);
  }
  if (parsed.data.status === "cancelled" && !parsed.data.reason?.trim()) {
    redirect(`/orders/${order.id}?notif=Alasan+pembatalan+wajib+diisi.&kind=error`);
  }

  const admin = createAdminClient();
  const { error } = await admin.rpc("transition_order_status", {
    p_tenant_id: context.tenant.id,
    p_order_id: order.id,
    p_actor_user_id: context.user.id,
    p_actor_role: context.membership.role,
    p_status: parsed.data.status,
    p_note: parsed.data.reason ?? null,
  });
  if (error) {
    console.error("[order] transition gagal:", error.message);
    redirect(`/orders/${order.id}?notif=Status+pesanan+gagal+diubah.&kind=error`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/orders");
  revalidatePath(`/orders/${order.id}`);
  redirect(`/orders/${order.id}?notif=Status+pesanan+diperbarui.&kind=success`);
}

