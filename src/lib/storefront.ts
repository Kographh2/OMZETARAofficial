import "server-only";
import {merchantAccess} from "./payments/billing";
import {getPlatformAdmin} from "./auth";
import { computeTenantAccess } from "@/lib/licensing";

import { createCashConfirmationToken, getCashConfirmationToken } from "@/lib/cash-token";
import { createAdminClient } from "@/lib/supabase/server";
import { isStoreOpenAt } from "@/lib/tenant-defaults";
import type {
  Category,
  License,
  Order,
  OrderItem,
  Payment,
  PlatformSettings,
  Plan,
  StoreCustomization,
  Tenant,
  TenantSettings,
} from "@/lib/types";

export interface PublicProductOptionValue {
  id: string;
  option_id: string;
  name: string;
  price_delta_idr: number;
  sort_order: number;
}

export interface PublicProductOption {
  id: string;
  product_id: string;
  name: string;
  is_required: boolean;
  max_select: number;
  sort_order: number;
  values: PublicProductOptionValue[];
}

export interface PublicProduct {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_idr: number;
  image_path: string | null;
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
  options: PublicProductOption[];
}

export interface PublicStore {
  tenant: Pick<
    Tenant,
    "id" | "name" | "slug" | "description" | "ordering_enabled" | "timezone" | "status"
  >;
  settings: TenantSettings;
  customization: StoreCustomization | null;
  plan: Pick<Plan, "id" | "code" | "name"> | null;
  categories: Category[];
  products: PublicProduct[];
  orderingOpen: boolean;
  closedReason: string | null;
  estimatedNotice: string | null;
  pointsEnabled?: boolean;
  vaAvailable?:boolean;
  care?:{va:boolean;qris:boolean};
  qrisAvailable: boolean;
}

export type PublicStoreResult =
  | { status: "ok"; store: PublicStore }
  | { status: "unavailable"; reason: string };

export function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

export async function getPublicStore(slugInput: string): Promise<PublicStoreResult> {
  const slug = normalizeSlug(slugInput);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { status: "unavailable", reason: "Toko tidak ditemukan." };
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { status: "unavailable", reason: "Layanan toko belum dikonfigurasi." };
  }

  const { data: tenantData } = await admin
    .from("tenants")
    .select("id, name, slug, description, ordering_enabled, timezone, status")
    .eq("slug", slug)
    .maybeSingle();
  const tenant = tenantData as PublicStore["tenant"] | null;
  if (!tenant) return { status: "unavailable", reason: "Toko tidak ditemukan." };
  if (tenant.status === "blocked" || tenant.status === "closed" || tenant.status === "suspended") {
    return { status: "unavailable", reason: "Toko sedang tidak tersedia." };
  }

  const [{ data: licenseData }, { data: settingsData }, { data: customizationData }, { data: platformData }, {data: points}] =
    await Promise.all([
      admin
        .from("licenses")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.from("tenant_settings").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin.from("store_customizations").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin.from("platform_settings").select("*").eq("id", 1).maybeSingle(),
      admin.from("point_programs").select("enabled").eq("tenant_id", tenant.id).maybeSingle(),
    ]);

  const license = licenseData as License | null;
  const platform = platformData as PlatformSettings | null;

  let plan: PublicStore["plan"] = null;
  if (license?.plan_id) {
    const { data: planData } = await admin
      .from("plans")
      .select("id, code, name")
      .eq("id", license.plan_id)
      .maybeSingle();
    plan = (planData as PublicStore["plan"] | null) ?? null;
  }
  const access = computeTenantAccess({
    tenantStatus: tenant.status,
    license,
    graceDays: platform?.grace_days ?? 7,
  });

  if (access.state === "blocked" || access.state === "suspended" || access.state === "unavailable") {
    return { status: "unavailable", reason: "Toko sedang tidak tersedia." };
  }
  if (access.state !== "active") {
    return { status: "unavailable", reason: "Toko belum aktif untuk menerima pesanan." };
  }
  if (platform?.maintenance_mode && !(await getPlatformAdmin())) {
    return { status: "unavailable", reason: "Layanan sedang dalam pemeliharaan." };
  }

  const settings = settingsData as TenantSettings | null;
  if (!settings) {
    return { status: "unavailable", reason: "Toko belum menyelesaikan pengaturan." };
  }

  const { data: categoriesData } = await admin
    .from("categories")
    .select("*")
    .eq("tenant_id", tenant.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  const categories = (categoriesData as Category[] | null) ?? [];

  const { data: productsData } = await admin
    .from("products")
    .select(
      "id, category_id, name, description, price_idr, image_path, is_available, is_featured, sort_order",
    )
    .eq("tenant_id", tenant.id)
    .eq("is_available", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  const products = (productsData as Omit<PublicProduct, "options">[] | null) ?? [];
  const productIds = products.map((product) => product.id);

  let options: Omit<PublicProductOption, "values">[] = [];
  let optionValues: PublicProductOptionValue[] = [];
  if (productIds.length > 0) {
    const { data: optionsData } = await admin
      .from("product_options")
      .select("id, product_id, name, is_required, max_select, sort_order")
      .in("product_id", productIds)
      .order("sort_order", { ascending: true });
    options = (optionsData as Omit<PublicProductOption, "values">[] | null) ?? [];
    const optionIds = options.map((option) => option.id);
    if (optionIds.length > 0) {
      const { data: valuesData } = await admin
        .from("product_option_values")
        .select("id, option_id, name, price_delta_idr, sort_order")
        .in("option_id", optionIds)
        .eq("is_available", true)
        .order("sort_order", { ascending: true });
      optionValues = (valuesData as PublicProductOptionValue[] | null) ?? [];
    }
  }

  const productsWithOptions: PublicProduct[] = products.map((product) => ({
    ...product,
    options: options
      .filter((option) => option.product_id === product.id)
      .map((option) => ({
        ...option,
        values: optionValues.filter((value) => value.option_id === option.id),
      })),
  }));

  const openNow = isStoreOpenAt(settings);
  const orderingOpen =
    tenant.ordering_enabled &&
    settings.accept_orders &&
    openNow &&
    (settings.allow_dine_in || settings.allow_takeaway || settings.allow_pickup);
  const closedReason = !tenant.ordering_enabled
    ? "Toko sedang menutup pesanan online."
    : !settings.accept_orders
      ? "Toko sedang tidak menerima pesanan baru."
      : !openNow
        ? `Toko menerima pesanan pada jam ${settings.open_time}–${settings.close_time} WIB.`
        : null;

  const accessPay=await merchantAccess(admin,tenant.id);
  return {
    status: "ok",
    store: {
      tenant,
      settings,
      customization: (customizationData as StoreCustomization | null) ?? null,
      plan,
      categories,
      products: productsWithOptions,
      orderingOpen,
      closedReason,
      estimatedNotice: null,
      pointsEnabled: points?.enabled===true,
      care:accessPay?.care,
      vaAvailable:!!accessPay?.va,
      qrisAvailable: !!accessPay?.qris,
    },
  };
}

export interface PublicCashToken {
  token: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

export interface PublicOrderStatus {
  queue: {channel:string;number:string;called:string|null;finished:boolean;ahead:number}|null;
  order: Pick<
    Order,
    | "id"
    | "order_number"
    | "source"
    | "status"
    | "order_type"
    | "total_idr"
    | "subtotal_idr"
    | "discount_idr"
    | "tax_idr"
    | "service_charge_idr"
    | "platform_fee_idr"
    | "created_at"
    | "paid_at"
    | "notes"
  >;
  items: OrderItem[];
  phone:boolean;
  counter: boolean;
  payment: Pick<
    Payment,
    "id" | "status" | "payment_method" | "paid_at" | "metadata" | "amount_idr" | "provider_reference"
  > | null;
  cashToken: PublicCashToken | null;
  tenantName: string;
  tenantSlug: string;
  customization: StoreCustomization | null;
  planCode: string | null;
  settings: Pick<TenantSettings, "bank_name" | "bank_account_number" | "bank_account_name" | "receipt_footer">;
}

export async function getPublicOrderStatus(
  slug: string,
  token: string,
  cashToken?: string,
): Promise<PublicOrderStatus | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^[0-9a-f-]{36}$/i.test(token)) return null;
  try {
    const admin = createAdminClient();
    const { data: tenantData } = await admin
      .from("tenants")
      .select("id, name, slug")
      .eq("slug", slug)
      .maybeSingle();
    const tenant = tenantData as Pick<Tenant, "id" | "name" | "slug"> | null;
    if (!tenant) return null;

    const { data: orderData } = await admin
      .from("orders")
      .select(
        "id, order_number, source, status, order_type, total_idr, subtotal_idr, discount_idr, tax_idr, service_charge_idr, platform_fee_idr, created_at, paid_at, notes",
      )
      .eq("tenant_id", tenant.id)
      .eq("public_token", token)
      .maybeSingle();
    const order = orderData as Order | null;
    if (!order) return null;

    const [{ data: itemsData }, { data: paymentData }, { data: settingsData }, { data: customizationData }, { data: licenseData }, {data: counter}] = await Promise.all([
      admin.from("order_items").select("*").eq("order_id",order.id).eq("tenant_id",tenant.id).order("id",{ascending:true}),
      admin.from("payments").select("id, status, payment_method, paid_at, metadata, amount_idr, provider_reference").eq("tenant_id",tenant.id).eq("order_id",order.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
      admin.from("tenant_settings").select("*").eq("tenant_id",tenant.id).maybeSingle(),
      admin.from("store_customizations").select("*").eq("tenant_id",tenant.id).maybeSingle(),
      admin.from("licenses").select("plan_id").eq("tenant_id",tenant.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
      admin.from("counter_orders").select("order_id,phone").eq("tenant_id",tenant.id).eq("order_id",order.id).maybeSingle(),
    ]);
    const settings = (settingsData as TenantSettings | null) ?? null;
    const customization = (customizationData as StoreCustomization | null) ?? null;
    const license = licenseData as { plan_id: string | null } | null;

    let planCode: string | null = null;
    if (license?.plan_id) {
      const { data: planData } = await admin.from("plans").select("code").eq("id", license.plan_id).maybeSingle();
      planCode = (planData as { code: string } | null)?.code ?? null;
    }

    const payment = (paymentData as PublicOrderStatus["payment"]) ?? null;
    let cashTokenState: PublicCashToken | null = null;
    if (payment?.payment_method === "cash" && payment.status === "awaiting_customer" && !order.paid_at) {
      try {
        if (cashToken) {
          const existing = await getCashConfirmationToken(admin, {
            tenantId: tenant.id,
            orderId: order.id,
            token: cashToken,
          });
          if (
            existing &&
            !existing.usedAt &&
            !existing.revokedAt &&
            new Date(existing.expiresAt).getTime() > Date.now()
          ) {
            cashTokenState = existing;
          }
        }
        if (!cashTokenState) {
          const created = await createCashConfirmationToken(admin, {
            tenantId: tenant.id,
            orderId: order.id,
            paymentId: payment.id,
          });
          if (created) {
            cashTokenState = {
              token: created.token,
              expiresAt: created.expiresAt,
              usedAt: null,
              revokedAt: null,
            };
          }
        }
      } catch (tokenError) {
        console.error("[public-order] token konfirmasi tunai gagal dibaca:", tokenError);
      }
    }

    const queue=order.source==="self_order"&&order.status!=="cancelled"&&order.status!=="completed"
      ? (await admin.rpc("queue_progress",{p_tenant:tenant.id,p_order:order.id})).data:null;
    return {
      phone:counter?.phone===true,
      counter:Boolean(counter),
      queue,
      order,
      items: (itemsData as OrderItem[] | null) ?? [],
      payment,
      cashToken: cashTokenState,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      customization,
      planCode,
      settings: {
        bank_name: settings?.bank_name ?? null,
        bank_account_number: settings?.bank_account_number ?? null,
        bank_account_name: settings?.bank_account_name ?? null,
        receipt_footer: settings?.receipt_footer ?? null,
      },
    };
  } catch {
    return null;
  }
}
