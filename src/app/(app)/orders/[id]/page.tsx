import {getPaymentAvailability} from "@/lib/payments";
import {settlementCalendar} from "@/lib/holiday-settlement";
import {runQueue} from "@/lib/queue-actions";
import {PaymentSound} from "@/components/payment-sound";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CreditCard, ExternalLink, MonitorSmartphone, Printer, ReceiptText } from "lucide-react";
import {PayTicket} from "@/components/pay-ticket"
import {channelCare} from "@/lib/payments/billing"
import {brandedQr} from "@/lib/branded-qr";
import QRCode from "qrcode";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, DefinitionRow, PageHeader } from "@/components/ui/layout";
import { createServerSupabase,createAdminClient } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { formatDateTime, formatIDR } from "@/lib/utils";
import { getAppUrl } from "@/lib/config";
import { qrisDetailsFromMetadata } from "@/lib/payments/qris";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  allowedTransitions,
  canTransitionOrder,
  paymentMethodLabel,
  paymentStatusTone,
} from "@/lib/orders/status";
import { changeOrderStatusAction, prepareOrderQrisAction } from "@/app/(app)/order-actions";
import { OrderDisplayPanel, type OrderDisplayItem } from "@/app/(app)/orders/[id]/order-display-panel";
import { OrderDisplayPublisher } from "@/app/(app)/orders/[id]/order-display-publisher";
import type { CustomerDisplayState } from "@/lib/customer-display";
import type { Branch, Order, OrderItem, OrderStatusEvent, Payment } from "@/lib/types";

export const metadata: Metadata = { title: "Detail pesanan" };

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ display?: string }>;
}) {
  const context = await requireTenantContext();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const { data: orderData } = await supabase
    .from("orders")
    .select("*, branch:branches(*)")
    .eq("id", id)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!orderData) notFound();
  const order = orderData as Order & { branch?: Branch | null };

  const queueNumber = order.source==="pos" && order.created_by===context.user.id && context.access.canWrite
    ? await runQueue({branch:order.branch_id,action:"read",id:null})
        .then(board=>board?.tickets.find(ticket=>ticket.id===order.id)?.number)
        .catch(()=>undefined)
    : undefined;

  const [itemsResult, paymentsResult, eventsResult] = await Promise.all([
    supabase.from("order_items").select("*").eq("order_id", order.id).eq("tenant_id", context.tenant.id).order("id"),
    supabase.from("payments").select("*").eq("order_id", order.id).eq("tenant_id", context.tenant.id).order("created_at", { ascending: false }),
    supabase
      .from("order_status_events")
      .select("*")
      .eq("order_id", order.id)
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: true }),
  ]);

  const items = (itemsResult.data ?? []) as OrderItem[];
  const payments = (paymentsResult.data ?? []) as Payment[];
  const events = (eventsResult.data ?? []) as OrderStatusEvent[];
  const transitions = allowedTransitions(order.status).filter((to) =>
    canTransitionOrder(order.status, to, context.membership.role),
  );
  const nextStatuses = transitions.filter((to) => to !== "cancelled");
  const canCancel = transitions.includes("cancelled");
  const paidPayment = payments.find((payment) => payment.status === "paid");
  const latestPayment =
    paidPayment ??
    payments.find((payment) => payment.status === "awaiting_customer") ??
    payments[0] ??
    null;
  const isPaid = Boolean(paidPayment || order.paid_at);
  const latestQris =
    latestPayment?.payment_method === "qris" ? qrisDetailsFromMetadata(latestPayment.metadata) : null;
  const latestQrisExpiry = latestQris?.expiresAt ? Date.parse(latestQris.expiresAt) : NaN;
  const latestQrisActive =
    latestPayment?.payment_method === "qris" &&
    latestPayment.status === "awaiting_customer" &&
    Boolean(latestQris) &&
    Number.isFinite(latestQrisExpiry) &&
    latestQrisExpiry > Date.now() + 30_000;
  const {data:counter}=order.source==="self_order"?await createAdminClient().from("counter_orders").select("order_id").eq("tenant_id",context.tenant.id).eq("order_id",order.id).maybeSingle():{data:null};
  const va=latestPayment?.payment_method==="va"&&latestPayment.status==="awaiting_customer"&&!isPaid&&order.status!=="cancelled"?latestPayment.metadata?.va as {expected:number;code:string;fee:number;live:boolean;expires:string}|undefined:null
  const vaPanel=va?<PayTicket channel={String(latestPayment?.metadata?.channel)} amount={va.expected} code={va.code} fee={va.fee} expires={va.expires} live={va.live}/>:null
  const care=await channelCare(createAdminClient())
  const counterQris=!care.qris&&!va&&Boolean(counter)&&settlementCalendar().paused&&getPaymentAvailability().enabled;
  const canRetryQris = !care.qris&&!va&&(!counter||counterQris)&&
    !isPaid &&
    context.access.canWrite &&
    order.status !== "cancelled" &&
    (counterQris||latestPayment?.payment_method === "qris") &&
    !latestQrisActive;

  if (query.display === "1") {
    const qris =
      latestPayment?.payment_method === "qris" && latestPayment.status === "awaiting_customer"
        ? qrisDetailsFromMetadata(latestPayment.metadata)
        : null;
    const qrisDataUrl = qris?.content
      ? await brandedQr(qris.content).catch(() => null)
      : null;
    const orderQrDataUrl =
      !isPaid && latestPayment?.payment_method === "cash"
        ? await QRCode.toDataURL(
            `${getAppUrl()}/order/${context.tenant.slug}/status/${order.public_token}`,
            {
              width: 360,
              margin: 1,
              color: { dark: "#1D1B18", light: "#FFFFFF" },
            },
          ).catch(() => null)
        : null;
    const displayItems: OrderDisplayItem[] = items.map((item) => ({
      name: item.product_name_snapshot,
      quantity: Number(item.quantity),
      unitPriceIdr: Number(item.unit_price_idr),
      lineTotalIdr: Number(item.line_total_idr),
      modifiers: Array.isArray(item.options_snapshot)
        ? item.options_snapshot.map((option) => `${option.name}: ${option.value}`)
        : [],
    }));

    const displayColumns = "display_channel_key";
    let displayChannelKey: string | null = null;
    if (order.branch_id) {
      const { data: branchDisplay } = await supabase
        .from("scanner_devices")
        .select(displayColumns)
        .eq("tenant_id", context.tenant.id)
        .eq("device_type", "customer_display")
        .eq("status", "paired")
        .eq("branch_id", order.branch_id)
        .is("revoked_at", null)
        .not("display_channel_key", "is", null)
        .order("paired_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      displayChannelKey = branchDisplay?.display_channel_key ?? null;
    }
    if (!displayChannelKey) {
      const { data: sharedDisplay } = await supabase
        .from("scanner_devices")
        .select(displayColumns)
        .eq("tenant_id", context.tenant.id)
        .eq("device_type", "customer_display")
        .eq("status", "paired")
        .is("branch_id", null)
        .is("revoked_at", null)
        .not("display_channel_key", "is", null)
        .order("paired_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      displayChannelKey = sharedDisplay?.display_channel_key ?? null;
    }
    const paymentMethod =
      latestPayment?.payment_method === "qris" || latestPayment?.payment_method === "cash"
        ? latestPayment.payment_method
        : "unpaid";
    const customerDisplayState: CustomerDisplayState = {
      mode: "order",
      tenantName: context.tenant.name,
      orderNumber: order.order_number,
      items: displayItems.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unitPriceIdr: item.unitPriceIdr,
        lineTotalIdr: item.lineTotalIdr,
        modifiers: item.modifiers,
      })),
      subtotalIdr: Number(order.subtotal_idr),
      discountIdr: Number(order.discount_idr),
      taxIdr: Number(order.tax_idr),
      serviceChargeIdr: Number(order.service_charge_idr),
      platformFeeIdr: Number(order.platform_fee_idr),
      totalIdr: Number(order.total_idr),
      paymentMethod,
      paymentStatus: isPaid ? "paid" : latestPayment?.status ?? null,
      orderStatus: order.status,
      qrisDataUrl,
      message: isPaid ? "Pembayaran diterima." : null,
      updatedAt: new Date().toISOString(),
    };

    return (
      <>
        <PaymentSound id={order.id} paid={isPaid} paidAt={order.paid_at??paidPayment?.paid_at} watch={order.status!=="cancelled"}/>
        <OrderDisplayPanel
          orderId={order.id}
          orderNumber={order.order_number}
          queueNumber={queueNumber}
          tenantName={context.tenant.name}
          branchName={order.branch?.name ?? null}
          items={displayItems}
          totals={{
            subtotalIdr: Number(order.subtotal_idr),
            discountIdr: Number(order.discount_idr),
            taxIdr: Number(order.tax_idr),
            serviceChargeIdr: Number(order.service_charge_idr),
            platformFeeIdr: Number(order.platform_fee_idr),
            totalIdr: Number(order.total_idr),
          }}
          paymentMethod={latestPayment?.payment_method ?? null}
          paymentStatus={latestPayment?.status ?? null}
          vaPanel={vaPanel}
          qrisDataUrl={qrisDataUrl}
          qrisExpiresAt={qris?.expiresAt ?? null}
          orderQrDataUrl={orderQrDataUrl}
          isPaid={isPaid}
        />
        <OrderDisplayPublisher channelKey={displayChannelKey} state={customerDisplayState} />
      </>
    );
  }

  return (
    <>
      <PaymentSound id={order.id} paid={isPaid} paidAt={order.paid_at??paidPayment?.paid_at} watch={order.status!=="cancelled"&&(!!va||latestPayment?.payment_method==="qris")}/>
      {vaPanel}
      <PageHeader
        title={queueNumber?order.order_number+" · Antrean "+queueNumber:order.order_number}
        breadcrumb={
          <Link href="/orders" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="h-3 w-3" /> Pesanan
          </Link>
        }
        description={`${formatDateTime(order.created_at)} · ${order.source === "self_order" ? "Pesanan mandiri" : "Kasir"}${order.branch?.name ? ` · ${order.branch.name}` : ""}`}
        actions={
          <>
            <ButtonLink href={`/orders/${order.id}?display=1`} external variant="secondary">
              <MonitorSmartphone className="h-4 w-4" /> Layar pelanggan
            </ButtonLink>
            <ButtonLink href={`/receipt/${order.id}`} variant="secondary" prefetch={false}>
              <Printer className="h-4 w-4" /> Struk
            </ButtonLink>
            {order.source === "self_order" ? (
              <ButtonLink href={`/order/${context.tenant.slug}/status/${order.public_token}`} external variant="secondary">
                <ExternalLink className="h-4 w-4" /> Status pelanggan
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        {order.paid_at ? <Badge tone="positive">Pembayaran lunas</Badge> : <Badge tone="warning">Belum lunas</Badge>}
        <Badge>{order.order_type.replace("_", " ")}</Badge>
        {order.offline_created_at ? (
          <Badge tone="neutral">Dibuat offline {formatDateTime(order.offline_created_at)}</Badge>
        ) : null}
      </div>

      {!context.access.canWrite ? (
        <Alert tone="warning" className="mb-4">Pesanan tidak dapat diubah karena {context.access.message.toLowerCase()}</Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Item pesanan" description={`${items.length} baris item`} />
            <div className="divide-y divide-line">
              {items.map((item) => {
                const options = Array.isArray(item.options_snapshot) ? item.options_snapshot : [];
                return (
                  <div key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        {item.product_name_snapshot} <span className="font-normal text-muted">× {Number(item.quantity)}</span>
                      </p>
                      {options.length > 0 ? (
                        <p className="mt-0.5 text-xs text-muted">
                          {options
                            .map((option: { name?: string; value?: string; priceDeltaIdr?: number }) => {
                              const delta = Number(option.priceDeltaIdr ?? 0);
                              return `${option.name ?? ""}: ${option.value ?? ""}${delta ? ` (${delta > 0 ? "+" : "−"}${formatIDR(Math.abs(delta))})` : ""}`;
                            })
                            .join(" · ")}
                        </p>
                      ) : null}
                      {item.notes ? <p className="mt-0.5 text-xs text-muted">Catatan: {item.notes}</p> : null}
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">{formatIDR(item.line_total_idr)}</p>
                  </div>
                );
              })}
            </div>
            <dl className="border-t border-line px-4 py-3 text-sm">
              <DefinitionRow label="Subtotal">{formatIDR(order.subtotal_idr)}</DefinitionRow>
              {order.discount_idr > 0 ? <DefinitionRow label="Diskon">−{formatIDR(order.discount_idr)}</DefinitionRow> : null}
              {order.service_charge_idr > 0 ? <DefinitionRow label="Service">{formatIDR(order.service_charge_idr)}</DefinitionRow> : null}
              {order.tax_idr > 0 ? <DefinitionRow label="Pajak (1%)">{formatIDR(order.tax_idr)}</DefinitionRow> : null}
              {order.platform_fee_idr > 0 ? <DefinitionRow label="Biaya platform">{formatIDR(order.platform_fee_idr)}</DefinitionRow> : null}
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <dt className="text-sm font-semibold text-ink">Total</dt>
                <dd className="text-base font-semibold tabular-nums text-ink">{formatIDR(order.total_idr)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Pembayaran" description="Status lunas hanya dari webhook QRIS terverifikasi atau konfirmasi tunai oleh kasir." />
            {payments.length === 0 ? (
              <div className="px-4 py-5 text-sm text-muted">
                Belum ada catatan pembayaran. Pesanan berstatus belum dibayar.
                {context.membership.role === "tenant_admin" && context.access.canWrite && order.status !== "cancelled" ? (
                  <p className="mt-2 text-xs">Pembayaran tunai hanya dapat dicatat saat membuat transaksi baru. Gunakan kasir untuk transaksi tunai.</p>
                ) : null}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {payments.map((payment) => (
                  <div key={payment.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-muted" />
                        <span className="text-sm font-medium text-ink">{paymentMethodLabel(payment.payment_method)}</span>
                        <Badge tone={paymentStatusTone(payment.status)}>{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</Badge>
                      </div>
                      <span className="text-sm font-medium tabular-nums">{formatIDR(payment.amount_idr)}</span>
                    </div>
                    <p className="mt-1 text-2xs text-muted">
                      Provider: {payment.provider}
                      {payment.provider_reference ? ` · Ref: ${payment.provider_reference}` : ""}
                      {payment.paid_at ? ` · Dibayar ${formatDateTime(payment.paid_at)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
            {canRetryQris ? (
              <div className="border-t border-line px-4 py-3">
                <form action={prepareOrderQrisAction}>
                  {counterQris&&<label className="mb-3 block text-sm">Cocokkan nama, item dan total. Ketik nomor dari pelanggan<input name="matchNumber" required autoComplete="off" className="mt-1 w-full rounded border p-2"/></label>}
                  <input type="hidden" name="orderId" value={order.id} />
                  <SubmitButton size="sm" pendingLabel="Menyiapkan QRIS…">
                    {counterQris?"Tampilkan QRIS di kasir":"Buat ulang QRIS"}
                  </SubmitButton>
                </form>
                <p className="mt-1.5 text-2xs leading-4 text-muted">
                  {counterQris?"Pelanggan membayar di tempat. Cocokkan nomor pesanan, lalu tunjukkan QRIS dari layar kasir.":"Gunakan jika QRIS gagal disiapkan atau sudah kedaluwarsa. Nominal mengikuti total pesanan di server."}
                </p>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Riwayat status" />
            {events.length === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">Belum ada riwayat status.</p>
            ) : (
              <ol className="space-y-0 px-4 py-3">
                {events.map((event, index) => (
                  <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < events.length - 1 ? <span className="absolute left-[5px] top-3 h-full w-px bg-line" aria-hidden /> : null}
                    <span className="relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-line bg-white" aria-hidden />
                    <div>
                      <p className="text-xs font-medium text-ink">
                        {event.from_status ? `${ORDER_STATUS_LABELS[event.from_status]} → ` : ""}
                        {ORDER_STATUS_LABELS[event.to_status]}
                      </p>
                      <p className="text-2xs text-muted">{formatDateTime(event.created_at)}</p>
                      {event.note ? <p className="mt-0.5 text-xs text-muted">{event.note}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Pelanggan" />
            <dl className="px-4 py-3">
              <DefinitionRow label="Nama">{order.customer_name || "—"}</DefinitionRow>
              <DefinitionRow label="Kontak">{order.customer_contact || "—"}</DefinitionRow>
              <DefinitionRow label="Jenis">{order.order_type.replace("_", " ")}</DefinitionRow>
              <DefinitionRow label="Cabang">{order.branch?.name || "—"}</DefinitionRow>
            </dl>
            {order.notes ? <p className="border-t border-line px-4 py-3 text-xs leading-5 text-muted">Catatan: {order.notes}</p> : null}
            {order.cancelled_reason ? (
              <p className="border-t border-line px-4 py-3 text-xs leading-5 text-danger">Dibatalkan: {order.cancelled_reason}</p>
            ) : null}
          </Card>

          {(!counter||isPaid)&&context.access.canWrite && nextStatuses.length > 0 ? (
            <Card>
              <CardHeader title="Perbarui status" description="Perubahan dicatat pada audit log." />
              <div className="space-y-2 p-4">
                {nextStatuses.map((next) => (
                  <form key={next} action={changeOrderStatusAction}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="status" value={next} />
                    <SubmitButton className="w-full" variant={next === "completed" ? "accent" : "primary"} pendingLabel="Memperbarui…">
                      {next === "accepted" ? "Terima pesanan" : next === "preparing" ? "Mulai disiapkan" : next === "ready" ? "Tandai siap" : "Selesaikan pesanan"}
                    </SubmitButton>
                  </form>
                ))}
              </div>
            </Card>
          ) : null}

          {context.access.canWrite && canCancel ? (
            <Card>
              <CardHeader title="Batalkan pesanan" description={context.membership.role === "cashier" ? "Kasir hanya dapat membatalkan pesanan yang masih menunggu." : "Alasan wajib diisi dan dicatat."} />
              <details className="p-4">
                <summary className="cursor-pointer text-xs font-medium text-danger">Buka formulir pembatalan</summary>
                <form action={changeOrderStatusAction} className="mt-3 space-y-2">
                  <input type="hidden" name="orderId" value={order.id} />
                  <input type="hidden" name="status" value="cancelled" />
                  <textarea
                    name="reason"
                    required
                    rows={2}
                    minLength={3}
                    maxLength={200}
                    className="input-base resize-y text-xs"
                    placeholder="Alasan pembatalan"
                  />
                  <SubmitButton
                    variant="danger"
                    size="sm"
                    className="w-full"
                    confirmMessage="Batalkan pesanan ini? Tindakan tidak dapat dibatalkan."
                    pendingLabel="Membatalkan…"
                  >
                    Batalkan pesanan
                  </SubmitButton>
                </form>
              </details>
            </Card>
          ) : null}

          <div className="rounded border border-line bg-white p-4 text-xs leading-5 text-muted">
            <ReceiptText className="mb-1.5 h-4 w-4 text-muted" />
            Struk mencetak salinan transaksi, bukan bukti pembayaran elektronik. Nominal dan status
            mengikuti data server saat halaman dibuka.
          </div>
        </div>
      </div>
    </>
  );
}
