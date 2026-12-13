import { NextResponse } from "next/server";
import { getScannerSession } from "@/lib/scanner";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit, requestKeyFromHeaders } from "@/lib/rate-limit";
import { hashCashToken } from "@/lib/cash-token";
import { extractCashToken } from "@/lib/scanner-cash";
import { scannerCashConfirmSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type CashOrderRow = {
  id: string;
  order_number: string;
  status: string;
  total_idr: number;
  paid_at: string | null;
  branch_id: string | null;
};

type CashPaymentRow = {
  id: string;
  status: string;
  payment_method: string | null;
  amount_idr: number;
};

type CashTokenRow = {
  id: string;
  order_id: string;
  payment_id: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  orders: CashOrderRow | CashOrderRow[] | null;
  payments: CashPaymentRow | CashPaymentRow[] | null;
};

function first<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function invalid(message: string, status = 409) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function loadToken(admin: ReturnType<typeof createAdminClient>, tokenHash: string, tenantId: string) {
  const { data, error } = await admin
    .from("cash_confirmation_tokens")
    .select(
      "id, order_id, payment_id, expires_at, used_at, revoked_at, orders(id, order_number, status, total_idr, paid_at, branch_id), payments(id, status, payment_method, amount_idr)",
    )
    .eq("token_hash", tokenHash)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error || !data) return null;
  return data as CashTokenRow;
}

function evaluateToken(
  row: CashTokenRow,
  session: NonNullable<Awaited<ReturnType<typeof getScannerSession>>>,
) {
  if (!row) return { ok: false as const, message: "QR ini bukan QR konfirmasi pembayaran tunai." };
  const order = first(row.orders);
  const payment = first(row.payments);
  if (!order || !payment) return { ok: false as const, message: "QR ini bukan QR konfirmasi pembayaran tunai." };

  if (row.used_at) return { ok: false as const, message: "Kode ini sudah dipakai." };
  if (row.revoked_at) return { ok: false as const, message: "Kode ini tidak lagi valid." };
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false as const, message: "Kode ini sudah kedaluwarsa. Tampilkan QR baru dari halaman status." };
  }
  if (order.status === "cancelled") return { ok: false as const, message: "Pesanan ini sudah dibatalkan." };
  if (order.paid_at || payment.status === "paid") {
    return { ok: false as const, message: "Pesanan ini sudah lunas." };
  }
  if (payment.payment_method !== "cash") {
    return { ok: false as const, message: "QR ini bukan QR konfirmasi pembayaran tunai." };
  }
  if (payment.status !== "awaiting_customer") {
    return { ok: false as const, message: "Pembayaran tunai ini tidak menunggu konfirmasi." };
  }
  if (payment.amount_idr !== order.total_idr) {
    return { ok: false as const, message: "Nominal tidak sesuai dengan data pesanan." };
  }
  if (session.branchId && order.branch_id && order.branch_id !== session.branchId) {
    return { ok: false as const, message: "Pesanan bukan milik cabang perangkat ini." };
  }
  return { ok: true as const, order, payment };
}

function summary(order: CashOrderRow, payment: CashPaymentRow) {
  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    totalIdr: order.total_idr,
    paid: Boolean(order.paid_at) || payment.status === "paid",
    paymentMethod: payment.payment_method,
    paymentStatus: payment.status,
  };
}

export async function POST(request: Request) {
  const ipLimit = rateLimit(requestKeyFromHeaders(request.headers, "scanner-cash-ip"), 120, 60_000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }

  const session = await getScannerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Perangkat belum terhubung atau sesi berakhir. Pairing ulang diperlukan." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (session.deviceType === "customer_display") {
    return NextResponse.json(
      { error: "Layar pelanggan tidak dapat mengonfirmasi pembayaran tunai." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const deviceLimit = rateLimit(`scanner-cash:${session.deviceId}`, 90, 60_000);
  if (!deviceLimit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak scan dari perangkat ini." },
      { status: 429, headers: { "Retry-After": String(deviceLimit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalid("Permintaan tidak valid.", 400);
  }
  const parsed = scannerCashConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return invalid("Kode konfirmasi tunai tidak valid.", 400);
  }

  const token = extractCashToken(parsed.data.token);
  if (!token) {
    return invalid("QR ini bukan QR konfirmasi pembayaran tunai.");
  }

  const admin = createAdminClient();
  const row = await loadToken(admin, hashCashToken(token), session.tenantId);
  if (!row) return invalid("QR ini bukan QR konfirmasi pembayaran tunai.");
  const checked = evaluateToken(row, session);
  if (!checked.ok) return invalid(checked.message, checked.message.includes("kedaluwarsa") ? 410 : 409);

  if (parsed.data.action === "preview") {
    return NextResponse.json(
      {
        ok: true,
        kind: "cash",
        canConfirm: true,
        expiresAt: row.expires_at,
        order: summary(checked.order, checked.payment),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data, error } = await admin.rpc("confirm_cash_payment", {
    p_tenant_id: session.tenantId,
    p_token_hash: hashCashToken(token),
    p_device_id: session.deviceId,
    p_device_name: session.deviceName,
    p_actor_user_id: null,
  });
  if (error) {
    const message = error.message;
    if (message.includes("CASH_TOKEN_ALREADY_USED")) return invalid("Kode ini sudah dipakai.", 409);
    if (message.includes("CASH_TOKEN_EXPIRED")) return invalid("Kode ini sudah kedaluwarsa. Tampilkan QR baru.", 410);
    if (message.includes("CASH_TOKEN_REVOKED")) return invalid("Kode ini tidak lagi valid.", 409);
    if (message.includes("PAYMENT_NOT_CASH")) return invalid("QR ini bukan QR konfirmasi pembayaran tunai.", 409);
    if (message.includes("PAYMENT_NOT_AWAITING")) return invalid("Pembayaran tunai ini tidak menunggu konfirmasi.", 409);
    if (message.includes("ORDER_ALREADY_PAID")) return invalid("Pesanan ini sudah lunas.", 409);
    if (message.includes("ORDER_CANCELLED")) return invalid("Pesanan ini sudah dibatalkan.", 409);
    if (message.includes("AMOUNT_MISMATCH")) return invalid("Nominal tidak sesuai dengan data pesanan.", 409);
    console.error("[scanner-cash] konfirmasi gagal:", message);
    return invalid("Pembayaran tunai gagal dikonfirmasi. Coba lagi.", 409);
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (!result?.payment_id) {
    return invalid("Pembayaran tunai gagal dikonfirmasi. Coba lagi.", 409);
  }

  return NextResponse.json(
    {
      ok: true,
      kind: "cash",
      paid: true,
      message: "Pembayaran tunai dikonfirmasi.",
      order: summary(checked.order, { ...checked.payment, status: "paid" }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}