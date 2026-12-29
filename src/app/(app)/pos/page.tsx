import type { Metadata } from "next";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { createAdminClient } from "@/lib/supabase/server";
import {channelCare} from "@/lib/payments/billing"
import { getPaymentAvailability } from "@/lib/payments";
import { getScannerSession } from "@/lib/scanner";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { PosClient, type PosProduct } from "./pos-client";
import type { Branch, Category, ProductOption, ProductOptionValue } from "@/lib/types";

export const metadata: Metadata = { title: "Kasir" };

export default async function PosPage() {
  const context = await requireTenantContext();
  if (!context.access.canWrite) {
    return (
      <>
        <PageHeader title="Kasir" />
        <Alert tone="warning" title="Kasir tidak tersedia">{context.access.message}</Alert>
      </>
    );
  }

  const supabase = await createServerSupabase();
  const [productsResult, optionsResult, categoriesResult, branchesResult] = await Promise.all([
    supabase
      .from("products")
      .select("id, category_id, name, sku, price_idr, is_available, category:categories(id, name)")
      .eq("tenant_id", context.tenant.id)
      .eq("is_available", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("product_options")
      .select("*, values:product_option_values(*)")
      .eq("tenant_id", context.tenant.id)
      .order("sort_order"),
    supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true)
      .order("created_at"),
  ]);

  const options = (optionsResult.data ?? []) as (ProductOption & { values?: ProductOptionValue[] })[];
  const productRows = (productsResult.data ?? []) as unknown as Array<
    Omit<PosProduct, "category" | "options"> & {
      category: { id: string; name: string } | { id: string; name: string }[] | null;
    }
  >;
  const products: PosProduct[] = productRows.map((product) => ({
    ...product,
    category: Array.isArray(product.category) ? product.category[0] ?? null : product.category,
    options: options
      .filter((option) => option.product_id === product.id)
      .map((option) => ({
        ...option,
        values: (option.values ?? []).filter((value) => value.is_available),
      })),
  }));

  const payment = getPaymentAvailability();
  const care=await channelCare(createAdminClient())
  const { data: enabledBranches } = await createAdminClient()
    .from("branch_channels")
    .select("branch_id,qris,va")
    .eq("tenant_id", context.tenant.id)
;
  const scannerSession = await getScannerSession();
  const ownDisplayKey =
    scannerSession?.tenantId === context.tenant.id ? scannerSession.displayChannelKey : null;
  const { data: displayData } = await supabase
    .from("scanner_devices")
    .select("branch_id, display_channel_key, paired_at")
    .eq("tenant_id", context.tenant.id)
    .eq("device_type", "customer_display")
    .eq("status", "paired")
    .is("revoked_at", null)
    .not("display_channel_key", "is", null)
    .order("paired_at", { ascending: false });
  const displayChannels = [
    ...(ownDisplayKey ? [{ branchId: scannerSession?.branchId ?? null, channelKey: ownDisplayKey }] : []),
    ...((displayData ?? []) as Array<{ branch_id: string | null; display_channel_key: string }>).map((device) => ({
      branchId: device.branch_id,
      channelKey: device.display_channel_key,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Kasir"
        description={`${context.tenant.name} · harga dihitung ulang di server sebelum transaksi disimpan.`}
        actions={
          <span className="rounded border border-line bg-white px-2.5 py-1.5 text-2xs text-muted">
            {context.profile?.display_name || "Kasir"} · {context.membership.role === "tenant_admin" ? "Admin" : "Kasir"}
          </span>
        }
      />

      <PosClient
        tenantId={context.tenant.id}
        cashierId={context.user.id}
        tenantName={context.tenant.name}
        products={products}
        categories={(categoriesResult.data ?? []) as Category[]}
        branches={(branchesResult.data ?? []) as Branch[]}
        settings={context.settings!}
        role={context.membership.role}
        care={care}
        vaBranches={(enabledBranches??[]).filter(row=>row.va).map(row=>row.branch_id)}
        qrisEnabled={payment.enabled&&!care.qris}
        qrisBranches={(enabledBranches ?? []).filter(row=>row.qris).map(row => row.branch_id)}
        qrisNotice={payment.notice}
        displayChannels={displayChannels}
        customerDisplayEnabled={context.settings?.customer_display_enabled ?? true}
      />
    </>
  );
}
