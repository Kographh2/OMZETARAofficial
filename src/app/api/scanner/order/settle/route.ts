import { NextResponse } from "next/server";
import { z } from "zod";
import { getScannerSession } from "@/lib/scanner";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const inputSchema = z.object({
  orderId: z.string().uuid(),
});

export async function POST(request: Request) {
  const session = await getScannerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Perangkat belum terhubung atau sesi berakhir. Pairing ulang diperlukan." },
      { status: 401 },
    );
  }
  if (session.deviceType === "customer_display") {
    return NextResponse.json(
      { error: "Layar pelanggan tidak dapat mengonfirmasi pembayaran." },
      { status: 403 },
    );
  }
  const limit = rateLimit(`scanner-settle:${session.deviceId}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak konfirmasi. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Pesanan tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, order_number, status, total_idr, paid_at, branch_id")
    .eq("id", parsed.data.orderId)
    .eq("tenant_id", session.tenantId)
    .maybeSingle();
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }
  if (session.branchId && order.branch_id && order.branch_id !== session.branchId) {
    return NextResponse.json(
      { error: "Pesanan bukan milik cabang perangkat ini." },
      { status: 403 },
    );
  }
  if (order.status === "cancelled") {
    return NextResponse.json({ error: "Pesanan sudah dibatalkan." }, { status: 409 });
  }
  if (order.paid_at) {
    return NextResponse.json(
      { ok: true, alreadyPaid: true, message: "Pesanan sudah lunas." },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data: payment } = await admin
    .from("payments")
    .select("id, status, payment_method, amount_idr")
    .eq("tenant_id", session.tenantId)
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (payment?.status === "paid") {
    return NextResponse.json(
      { ok: true, alreadyPaid: true, message: "Pesanan sudah lunas." },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!payment || payment.payment_method !== "cash" || payment.status !== "awaiting_customer") {
    return NextResponse.json(
      { error: "Pembayaran tunai yang menunggu konfirmasi tidak ditemukan." },
      { status: 409 },
    );
  }

  const { error } = await admin.rpc("settle_order_payment", {
    p_tenant_id: session.tenantId,
    p_order_id: order.id,
    p_payment_id: payment.id,
    p_provider: "manual",
    p_provider_reference: `scanner-cash:${payment.id}`,
    p_payment_method: "cash",
    p_idempotency_key: `cash-confirm:${payment.id}`,
    p_actor_user_id: null,
    p_metadata: {
      confirmed_via: "scanner",
      scanner_device_id: session.deviceId,
      scanner_device_name: session.deviceName,
    },
  });
  if (error) {
    console.error("[scanner] konfirmasi tunai gagal:", error.message);
    return NextResponse.json(
      { error: "Pembayaran tunai gagal dikonfirmasi. Periksa status pesanan." },
      { status: 409 },
    );
  }

  return NextResponse.json(
    { ok: true, paid: true, message: "Pembayaran tunai dicatat." },
    { headers: { "Cache-Control": "no-store" } },
  );
}
