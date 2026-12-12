import { NextResponse } from "next/server";
import { getScannerSession } from "@/lib/scanner";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import { orderStatusPath, parseOrderStatusLink } from "@/lib/order-links";
import { getAppUrl } from "@/lib/config";
import { scannerScanApiSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ipLimit = rateLimit(requestKeyFromHeaders(request.headers, "scanner-ip"), 120, 60_000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak scan. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }

  const session = await getScannerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Perangkat belum terhubung atau sesi berakhir. Pairing ulang diperlukan." },
      { status: 401 },
    );
  }

  const scanLimit = rateLimit(`scanner-device:${session.deviceId}`, 90, 60_000);
  if (!scanLimit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak scan dari perangkat ini." },
      { status: 429, headers: { "Retry-After": String(scanLimit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const parsed = scannerScanApiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Kode tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();

  const orderLink = parseOrderStatusLink(parsed.data.payload);
  if (orderLink) {
    if (orderLink.slug !== session.tenantSlug) {
      return NextResponse.json(
        { error: "QR pesanan bukan milik toko perangkat ini." },
        { status: 403 },
      );
    }
    const { data: order } = await admin
      .from("orders")
      .select("id, order_number, status, total_idr, paid_at, public_token, branch_id")
      .eq("tenant_id", session.tenantId)
      .eq("public_token", orderLink.token)
      .maybeSingle();
    if (!order) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan untuk toko ini." },
        { status: 404 },
      );
    }
    if (session.branchId && order.branch_id && order.branch_id !== session.branchId) {
      return NextResponse.json(
        { error: "Pesanan bukan milik cabang perangkat ini." },
        { status: 403 },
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
    const paid = Boolean(order.paid_at) || payment?.status === "paid";
    await admin
      .from("scanner_devices")
      .update({ last_seen_at: new Date().toISOString(), status: "paired" })
      .eq("id", session.deviceId);

    return NextResponse.json(
      {
        ok: true,
        kind: "order",
        receivedAt: new Date().toISOString(),
        order: {
          id: order.id,
          orderNumber: order.order_number,
          status: order.status,
          totalIdr: Number(order.total_idr),
          paid,
          paymentMethod: payment?.payment_method ?? null,
          paymentStatus: paid ? "paid" : payment?.status ?? null,
          canSettleCash:
            !paid &&
            payment?.payment_method === "cash" &&
            payment?.status === "awaiting_customer" &&
            order.status !== "cancelled",
          statusUrl: `${getAppUrl()}${orderStatusPath(session.tenantSlug, order.public_token)}`,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data: recent } = await admin
    .from("scanner_scan_events")
    .select("id, received_at")
    .eq("device_id", session.deviceId)
    .eq("payload", parsed.data.payload)
    .gte("received_at", new Date(Date.now() - 3_000).toISOString())
    .limit(1)
    .maybeSingle();
  if (recent) {
    return NextResponse.json({ ok: true, duplicate: true, eventId: recent.id, receivedAt: recent.received_at });
  }

  const { data: event, error } = await admin
    .from("scanner_scan_events")
    .insert({
      tenant_id: session.tenantId,
      branch_id: session.branchId,
      device_id: session.deviceId,
      payload: parsed.data.payload,
      status: "pending",
    })
    .select("id, received_at")
    .single();
  if (error || !event) {
    console.error("[scanner] simpan scan gagal:", error?.message ?? "unknown");
    return NextResponse.json({ error: "Kode gagal disimpan." }, { status: 500 });
  }

  await admin
    .from("scanner_devices")
    .update({ last_seen_at: new Date().toISOString(), status: "paired" })
    .eq("id", session.deviceId);

  return NextResponse.json(
    { ok: true, eventId: event.id, receivedAt: event.received_at },
    { headers: { "Cache-Control": "no-store" } },
  );
}
