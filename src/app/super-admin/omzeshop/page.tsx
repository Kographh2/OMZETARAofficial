import { Market } from "@/omzeshop/market";
import { readShop } from "@/omzeshop/server";
export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "OMZESHOP · Konsol Beta" } };
export default async function Page() {
  const data = await readShop(true);
  return <Market initial={data} path={[]} staff base="/super-admin/omzeshop" />;
}
