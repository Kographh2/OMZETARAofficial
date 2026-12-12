import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  ExternalLink,
  Plus,
  ShoppingCart,
  Store,
  TriangleAlert,
} from "lucide-react";
import { Badge, StatCard } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/layout";
import { CopyLink } from "@/components/copy-link";
import { LicenseNotice } from "@/components/license-notice";
import { createServerSupabase } from "@/lib/supabase/server";
import { publicOrderUrl } from "@/lib/config";
import { requireTenantContext } from "@/lib/tenant";
import { formatDateTime, formatIDR, startOfJakartaDay } from "@/lib/utils";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from "@/lib/orders/status";
import type { Order, Product } from "@/lib/types";

export const metadata: Metadata = { title: "Ringkasan" };

export default async function DashboardPage() {
  const context = await requireTenantContext();
  const supabase = await createServerSupabase();
  const todayStart = startOfJakartaDay().toISOString();

  const [ordersResult, recentResult, productsResult, staffResult, branchesResult] = await Promise.all([
    supabase
      .from("orders")
      .select("id, status, total_idr, platform_fee_idr, created_at")
      .eq("tenant_id", context.tenant.id)
      .gte("created_at", todayStart)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("orders")
      .select("id, order_number, customer_name, status, total_idr, created_at, source")
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("products")
      .select("id, name, track_stock, stock_quantity, low_stock_threshold, is_available")
      .eq("tenant_id", context.tenant.id),
    supabase
      .from("tenant_memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true),
    supabase
      .from("branches")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true),
  ]);

  const todayOrders = (ordersResult.data ?? []) as Pick<Order, "id" | "status" | "total_idr" | "platform_fee_idr" | "created_at">[];
  const activeOrders = todayOrders.filter((order) => !["cancelled"].includes(order.status));
  const revenue = activeOrders
    .filter((order) => order.status === "completed")
    .reduce((sum, order) => sum + Math.max(0, Number(order.total_idr) - Number(order.platform_fee_idr)), 0);
  const openOrders = todayOrders.filter((order) => ["pending", "accepted", "preparing", "ready"].includes(order.status)).length;
  const recent = (recentResult.data ?? []) as Pick<
    Order,
    "id" | "order_number" | "customer_name" | "status" | "total_idr" | "created_at" | "source"
  >[];
  const products = (productsResult.data ?? []) as Pick<
    Product,
    "id" | "name" | "track_stock" | "stock_quantity" | "low_stock_threshold" | "is_available"
  >[];
  const lowStock = products.filter(
    (product) =>
      product.track_stock &&
      product.stock_quantity !== null &&
      Number(product.stock_quantity) <= Number(product.low_stock_threshold ?? 5),
  );
  const staffCount = staffResult.count ?? 0;
  const branchCount = branchesResult.count ?? 0;
  const setup = [
    { label: "Buat produk pertama", done: products.length > 0, href: "/products/new" },
    { label: "Atur jam operasional", done: (context.settings?.open_time ?? "") !== "08:00", href: "/settings" },
    { label: "Unggah logo toko", done: Boolean(context.customization?.logo_path), href: "/settings#tampilan" },
    { label: "Undang staf kasir", done: staffCount > 1, href: "/staff" },
    { label: "Periksa tautan pesanan", done: context.tenant.ordering_enabled && context.access.canOrder, href: `/order/${context.tenant.slug}` },
  ];
  const setupDone = setup.filter((item) => item.done).length;
  const storeUrl = publicOrderUrl(context.tenant.slug);

  return (
    <>
      <PageHeader
        title={`Selamat datang, ${context.profile?.display_name?.split(" ")[0] || "Pengelola"}`}
        description={`Ringkasan ${context.tenant.name} hari ini. Semua waktu mengikuti Asia/Jakarta.`}
        actions={
          context.access.canWrite ? (
            <ButtonLink href="/pos" variant="primary" size="md">
              <ShoppingCart className="h-4 w-4" /> Buka kasir
            </ButtonLink>
          ) : null
        }
      />

      <LicenseNotice access={context.access} license={context.license} planName={context.plan?.name ?? null} />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pesanan hari ini" value={todayOrders.length} hint={`${openOrders} masih berjalan`} />
        <StatCard label="Penjualan selesai" value={formatIDR(revenue)} hint="Pesanan berstatus selesai" tone="positive" />
        <StatCard
          label="Rata-rata transaksi"
          value={formatIDR(activeOrders.length ? Math.round(revenue / Math.max(1, activeOrders.length)) : 0)}
          hint="Dari pesanan hari ini"
        />
        <StatCard
          label="Stok menipis"
          value={lowStock.length}
          hint={lowStock.length ? "Perlu dicek di inventaris" : "Tidak ada peringatan"}
          tone={lowStock.length ? "danger" : "default"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader
            title="Pesanan terbaru"
            description="Pembaruan terakhir dari kasir dan pesanan mandiri."
            action={
              <Link href="/orders" className="text-xs font-medium text-accent hover:underline">
                Lihat semua
              </Link>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="Belum ada pesanan"
              description="Pesanan dari kasir dan tautan pemesanan akan muncul di sini."
              action={context.access.canWrite ? <ButtonLink href="/pos" size="sm">Buat transaksi</ButtonLink> : undefined}
            />
          ) : (
            <div className="divide-y divide-line">
              {recent.map((order) => (
                <Link
                  key={order.id}
                  href={`/orders/${order.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-medium text-ink">{order.order_number}</p>
                      <Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
                      {order.source === "self_order" ? <Badge tone="info">Mandiri</Badge> : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {order.customer_name || "Tanpa nama"} · {formatDateTime(order.created_at)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">{formatIDR(order.total_idr)}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Tautan pesanan"
              description="Bagikan ke pelanggan atau cetak menjadi QR."
              action={<Badge tone={context.access.canOrder && context.tenant.ordering_enabled ? "positive" : "warning"}>{context.access.canOrder && context.tenant.ordering_enabled ? "Terbuka" : "Tertutup"}</Badge>}
            />
            <div className="p-4">
              <p className="break-all rounded border border-line bg-paper px-2.5 py-2 text-xs text-ink">{storeUrl}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyLink value={storeUrl} />
                <ButtonLink href={`/order/${context.tenant.slug}`} external variant="secondary" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" /> Buka
                </ButtonLink>
              </div>
              <p className="mt-3 text-xs leading-5 text-muted">
                Tautan hanya melayani pemesanan jika lisensi aktif, jam buka sesuai, dan
                pesanan mandiri diaktifkan.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Persiapan toko" description={`${setupDone} dari ${setup.length} selesai`} />
            <ul className="divide-y divide-line">
              {setup.map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-paper">
                    <span className={item.done ? "text-muted line-through" : "text-ink"}>{item.label}</span>
                    {item.done ? (
                      <span className="text-2xs font-medium text-positive">Selesai</span>
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 text-muted" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <div className="grid grid-cols-3 gap-2">
            <Link href="/products/new" className="card-base flex flex-col items-center gap-1.5 px-2 py-3 text-center hover:border-ink/30">
              <Plus className="h-4 w-4 text-accent" />
              <span className="text-2xs font-medium text-ink">Produk</span>
            </Link>
            <Link href="/staff" className="card-base flex flex-col items-center gap-1.5 px-2 py-3 text-center hover:border-ink/30">
              <Store className="h-4 w-4 text-accent" />
              <span className="text-2xs font-medium text-ink">Staf</span>
            </Link>
            <Link href="/inventory" className="card-base flex flex-col items-center gap-1.5 px-2 py-3 text-center hover:border-ink/30">
              <Boxes className="h-4 w-4 text-accent" />
              <span className="text-2xs font-medium text-ink">Stok</span>
            </Link>
          </div>
        </div>
      </div>

      {lowStock.length > 0 ? (
        <Card className="mt-4 border-warning/30">
          <CardHeader
            title="Stok perlu perhatian"
            description="Produk dengan stok di bawah ambang batas."
            action={<Link href="/inventory" className="text-xs font-medium text-accent hover:underline">Kelola stok</Link>}
          />
          <div className="divide-y divide-line">
            {lowStock.slice(0, 5).map((product) => (
              <div key={product.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="flex items-center gap-2 text-sm text-ink">
                  <TriangleAlert className="h-3.5 w-3.5 text-warning" />
                  {product.name}
                </div>
                <span className="text-xs font-medium tabular-nums text-warning">
                  {Number(product.stock_quantity ?? 0)} tersisa
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
