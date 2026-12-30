import { headers } from "next/headers";
import { isShopHost } from "@/lib/supabase/middleware";
import { readShop } from "@/omzeshop/server";
import { Market } from "@/omzeshop/market";
export const dynamic = "force-dynamic";
import { cache } from "react";
const snapshot = cache(() => readShop(false).catch(() => null));
export async function generateMetadata({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  const data = await snapshot();
  const shop = data?.stores.find((t) => t.slug === path[0] && t.approved);
  const product =
    path[0] === "produk"
      ? data?.products.find(
          (p) =>
            p.id === path[1] &&
            p.visible &&
            data.stores.some((s) => s.id === p.tenant_id && s.approved),
        )
      : undefined;
  const title =
    shop || product
      ? (shop?.name || product?.name) + " · OMZESHOP Beta"
      : "OMZESHOP Beta · Belanja dari toko lokal";
  const url =
    "https://store.omzetara.biz.id/" +
    (shop?.slug || (product ? "produk/" + product.id : ""));
  return {
    title: { absolute: title },
    applicationName: "OMZESHOP Beta",
    manifest: "/brand/shop.webmanifest",
    description: "Temukan produk toko lokal dan pantau pengiriman pesanan.",
    alternates: { canonical: url },
    openGraph: {
      title,
      url,
      ...(product ? { images: [product.image] } : {}),
      siteName: "OMZESHOP",
    },
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  const initial = await snapshot();
  const requestHeaders=await headers()
  const storefront=requestHeaders.get("x-omzeshop-surface")==="store"||isShopHost(requestHeaders.get("host"))||isShopHost(requestHeaders.get("x-forwarded-host"))
  return (
    <Market
      path={path}
      initial={initial}
      base={storefront ? "" : "/omzeshop"}
    />
  );
}
