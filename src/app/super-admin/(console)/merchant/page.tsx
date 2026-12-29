import { MerchantSettings } from "@/components/merchant-settings";
export const dynamic = "force-dynamic";
export const metadata = { title: "Merchant & pembayaran" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    shop?: string;
    q?: string;
    result?: string;
    page?: string;
  }>;
}) {
  return <MerchantSettings platform query={await searchParams} />;
}
