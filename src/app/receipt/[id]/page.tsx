import {PointTools} from "@/components/point-tools"
import {staffPoints} from "@/lib/point-actions"
import {getAppUrl} from "@/lib/config"
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BrandWordmark } from "@/components/brand";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAssetUrl } from "@/lib/storage";
import { requireTenantContext } from "@/lib/tenant";
import { formatDateTime, formatIDR } from "@/lib/utils";
import { ORDER_STATUS_LABELS, paymentMethodLabel } from "@/lib/orders/status";
import { PrintButton } from "./print-button";
import type { Branch, Order, OrderItem, Payment } from "@/lib/types";

export const metadata: Metadata = { title: "Struk", robots: { index: false, follow: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await requireTenantContext();
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: orderData } = await supabase
    .from("orders")
    .select("*, branch:branches(*)")
    .eq("id", id)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!orderData) notFound();
  const order = orderData as Order & { branch?: Branch | null };

  const [{ data: itemsData }, { data: paymentsData }] = await Promise.all([
    supabase.from("order_items").select("*").eq("order_id", order.id).eq("tenant_id", context.tenant.id).order("id"),
    supabase.from("payments").select("*").eq("order_id", order.id).eq("tenant_id", context.tenant.id).order("created_at", { ascending: false }),
  ]);
  const items = (itemsData ?? []) as OrderItem[];
  const payments = (paymentsData ?? []) as Payment[];
  const paid = payments.find((payment) => payment.status === "paid") ?? null;
  const logoUrl = getAssetUrl(context.customization?.logo_path);

  return (
    <div className="min-h-screen bg-paper">
      <div className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href={`/orders/${order.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke pesanan
          </Link>
          <PrintButton />
        </div>
      </div>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="receipt-print font-mono mx-auto max-w-[80mm] rounded border border-line bg-white p-4 text-ink shadow-panel">
          <div className="text-center">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="mx-auto mb-2 h-12 w-auto object-contain" />
            ) : null}
            <p className="text-sm font-semibold">{context.tenant.name}</p>
            {order.branch?.name ? <p className="text-2xs text-muted">{order.branch.name}</p> : null}
            {order.branch?.address ? <p className="mt-0.5 text-2xs leading-4 text-muted">{order.branch.address}</p> : null}
            {order.branch?.phone ? <p className="text-2xs text-muted">{order.branch.phone}</p> : null}
          </div>

          <div className="my-3 border-y border-dashed border-line py-2 text-2xs">
            <div className="flex justify-between"><span className="text-muted">Nomor</span><span className="font-medium">{order.order_number}</span></div>
            <div className="flex justify-between"><span className="text-muted">Waktu</span><span>{formatDateTime(order.created_at)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Tipe</span><span className="capitalize">{order.order_type.replace("_", " ")}</span></div>
            <div className="flex justify-between"><span className="text-muted">Status</span><span>{ORDER_STATUS_LABELS[order.status]}</span></div>
            {order.customer_name ? <div className="flex justify-between"><span className="text-muted">Pelanggan</span><span>{order.customer_name}</span></div> : null}
          </div>

          <div className="space-y-1.5 text-2xs">
            {items.map((item) => {
              const options = Array.isArray(item.options_snapshot) ? item.options_snapshot : [];
              return (
                <div key={item.id}>
                  <div className="flex justify-between gap-3">
                    <span className="w-6 shrink-0">{Number(item.quantity)}×</span><span className="min-w-0 flex-1 break-words">{item.product_name_snapshot}</span>
                    <span className="shrink-0 tabular-nums">{formatIDR(item.line_total_idr)}</span>
                  </div>
                  {options.length > 0 ? (
                    <p className="pl-2 text-[10px] leading-4 text-muted">
                      {options.map((option: { name?: string; value?: string }) => `${option.name ?? ""}: ${option.value ?? ""}`).join(", ")}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-3 space-y-1 border-t border-dashed border-line pt-2 text-2xs">
            <div className="flex justify-between"><span className="text-muted">Subtotal · {items.reduce((n,i)=>n+Number(i.quantity),0)} item</span><span className="tabular-nums">{formatIDR(order.subtotal_idr)}</span></div>
            {order.discount_idr > 0 ? <div className="flex justify-between"><span className="text-muted">Diskon</span><span className="tabular-nums">−{formatIDR(order.discount_idr)}</span></div> : null}
            {order.service_charge_idr > 0 ? <div className="flex justify-between"><span className="text-muted">Service</span><span className="tabular-nums">{formatIDR(order.service_charge_idr)}</span></div> : null}
            {order.tax_idr > 0 ? <div className="flex justify-between"><span className="text-muted">Pajak</span><span className="tabular-nums">{formatIDR(order.tax_idr)}</span></div> : null}
            {order.platform_fee_idr > 0 ? <div className="flex justify-between"><span className="text-muted">Biaya platform</span><span className="tabular-nums">{formatIDR(order.platform_fee_idr)}</span></div> : null}
            <div className="flex justify-between border-y-2 border-current py-2 text-base font-bold"><span>Total akhir</span><span className="tabular-nums">{formatIDR(order.total_idr)}</span></div>
          </div>

          <div className="mt-2 border-t border-dashed border-line pt-2 text-2xs">
            {paid ? (
              <div className="flex justify-between"><span className="text-muted">Dibayar</span><span className="font-medium">Lunas · {paymentMethodLabel(paid.payment_method)}</span></div>
            ) : (
              <p className="text-center font-medium">BELUM LUNAS</p>
            )}
          </div>


          {order.notes ? <p className="mt-2 text-[10px] leading-4 text-muted">Catatan: {order.notes}</p> : null}
          <p className="mt-3 text-center text-[10px] leading-4 text-muted">
            {context.settings?.receipt_footer || "Terima kasih telah berbelanja."}
          </p>
          {paid&&order.paid_at&&<PointTools call={staffPoints} oid={order.id} base={getAppUrl()}/>}
          <p className="mt-1 text-center text-[9px] text-muted">Dicetak dari OMZETARA · {formatDateTime(new Date())}</p>
        </div>
        <div className="no-print mt-4 flex justify-center opacity-60">
          <BrandWordmark />
        </div>
      </main>
    </div>
  );
}
