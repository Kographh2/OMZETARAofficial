import { MerchantSettings } from "@/components/merchant-settings";
export const dynamic = "force-dynamic";
export const metadata = { title: "Metode pembayaran" };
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
  return <MerchantSettings query={await searchParams} />;
}
