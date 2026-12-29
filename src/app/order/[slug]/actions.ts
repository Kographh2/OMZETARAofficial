"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requestKeyFromHeaders, rateLimit } from "@/lib/rate-limit";
import {
  submitPublicOrder,
  type PublicOrderResult,
} from "@/lib/orders/public-order";

function parseSlug(value: FormDataEntryValue | string | null): string {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw) ? raw : "";
}

function redirectError(slug: string, message: string): never {
  redirect(`/order/${slug}?notif=${encodeURIComponent(message)}&kind=error`);
}

export async function submitPublicOrderAction(formData: FormData): Promise<void> {
  const slug = parseSlug(formData.get("slug"));
  if (!slug) {
    redirect("/?notif=Tautan+toko+tidak+valid.&kind=error");
  }

  const requestHeaders = await headers();
  const shortLimit = rateLimit(requestKeyFromHeaders(requestHeaders, "public-order:short"), 5, 5 * 60_000);
  if (!shortLimit.ok) {
    redirectError(slug, "Pesanan terlalu sering dibuat. Tunggu beberapa menit.");
  }
  const dailyLimit = rateLimit(requestKeyFromHeaders(requestHeaders, "public-order:day"), 30, 24 * 60 * 60_000);
  if (!dailyLimit.ok) {
    redirectError(slug, "Batas pesanan harian tercapai.");
  }

  const raw = formData.get("payload");
  if (typeof raw !== "string") {
    redirectError(slug, "Data pesanan tidak valid.");
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    redirectError(slug, "Data pesanan tidak valid.");
  }

  const result = await submitPublicOrder({ slug, payload: json });
  if (!result.ok) {
    redirectError(slug, result.error);
  }

  const { order, paymentWarning, offline, cashToken } = result;
  revalidatePath(`/order/${slug}`);
  revalidatePath(`/order/${slug}/status/${order.public_token}`);
  const message =
    paymentWarning ??
    (result.va?"Pesanan diterima. Bayar melalui Virtual Account di bawah.":result.counterQris
      ? `Pesanan ${order.order_number} diterima. Tunjukkan nomor pesanan dan pindai QRIS di kasir.`
      : offline
      ? `Pesanan offline ${order.order_number} terkirim dan diterima toko. Bayar tunai di kasir.`
      : cashToken
        ? `Pesanan ${order.order_number} diterima. Tunjukkan QR konfirmasi tunai kepada kasir setelah membayar.`
        : `Pesanan ${order.order_number} diterima. Tunjukkan QRIS kepada kasir untuk pembayaran.`);
  redirect(
    `/order/${slug}/status/${order.public_token}?cashToken=${cashToken ? encodeURIComponent(cashToken) : ""}&notif=${encodeURIComponent(message)}&kind=${
      paymentWarning ? "error" : "success"
    }`,
  );
}

/**
 * JSON-returning endpoint for the browser offline queue. The payload is the
 * exact queued cart; the server still validates prices, tenant status, stock,
 * geofence, and idempotency before creating anything.
 */
export async function submitQueuedPublicOrderAction(input: {
  slug: string;
  payload: unknown;
}): Promise<PublicOrderResult> {
  const slug = parseSlug(input.slug);
  if (!slug) return { ok: false, code: "invalid", error: "Tautan toko tidak valid." };

  const requestHeaders = await headers();
  const shortLimit = rateLimit(requestKeyFromHeaders(requestHeaders, "public-order:sync"), 20, 5 * 60_000);
  if (!shortLimit.ok) {
    return { ok: false, error: "Sinkronisasi terlalu sering. Coba lagi beberapa menit." };
  }
  const dailyLimit = rateLimit(requestKeyFromHeaders(requestHeaders, "public-order:day"), 30, 24 * 60 * 60_000);
  if (!dailyLimit.ok) {
    return { ok: false, error: "Batas pesanan harian tercapai." };
  }

  const result = await submitPublicOrder({ slug, payload: input.payload });
  if (result.ok) {
    revalidatePath(`/order/${slug}`);
    revalidatePath(`/order/${slug}/status/${result.order.public_token}`);
  }
  return result;
}
