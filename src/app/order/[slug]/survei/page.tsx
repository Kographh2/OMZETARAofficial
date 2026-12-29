import { createAdminClient } from "@/lib/supabase/server";
import { z } from "zod";
import { notFound } from "next/navigation";
import Survey from "./survey";
import { rateLimit } from "@/lib/rate-limit";
export const metadata = {
  title: "Survei pelanggan",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
async function send(ticket: string, f: FormData) {
  "use server";
  const values = z
    .object({
      ticket: z.string().uuid(),
      stars: z.coerce.number().int().min(1).max(5),
      note: z.string().trim().max(500),
    })
    .safeParse({ ticket, stars: f.get("stars"), note: f.get("note") });
  if (!values.success || !rateLimit("survey:" + ticket, 5, 60000).ok)
    return false;
  const { data } = await createAdminClient().rpc("answer_feedback", {
    k: ticket,
    stars: values.data.stars,
    note: values.data.note,
  });
  return data === true;
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params,
    { t } = await searchParams;
  if (!t || !z.string().uuid().safeParse(t).success) notFound();
  const db = createAdminClient();
  const { data: shop } = await db
    .from("tenants")
    .select("id,name")
    .eq("slug", slug)
    .maybeSingle();
  if (!shop) notFound();
  const { data } = await db
    .from("receipt_feedback")
    .select("answered_at,expires_at")
    .eq("tenant_id", shop.id)
    .eq("ticket", t)
    .maybeSingle();
  if (!data) notFound();
  const { data: program } = await db
    .from("point_programs")
    .select("enabled")
    .eq("tenant_id", shop.id)
    .maybeSingle();
  return (
    <main className="mx-auto max-w-lg space-y-5 p-5 pt-10">
      <p className="font-semibold text-accent">OMZETARA / {shop.name}</p>
      {Date.parse(data.expires_at) <= Date.now() ? (
        <p>Tautan struk sudah kedaluwarsa.</p>
      ) : (
        <Survey
          action={send.bind(null, t)}
          slug={slug}
          points={!!program?.enabled}
          answered={!!data.answered_at}
        />
      )}
    </main>
  );
}
