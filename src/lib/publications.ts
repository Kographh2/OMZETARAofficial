import "server-only";
import { icons as symbols } from "lucide-react";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { getMarketingSettings, getSupportWhatsApp } from "@/lib/public-data";
export const icons = Object.keys(symbols).sort();
export const bioSchema = z.object({
  title: z.string().trim().min(1).max(48),
  text: z.string().trim().min(1).max(200),
  links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(55),
        icon: z.string().refine((key) => icons.includes(key)),
        url: z
          .string()
          .url()
          .max(500)
          .refine((u) => {
            try {
              const v = new URL(u);
              return v.protocol === "https:" && !v.username && !v.password;
            } catch {
              return false;
            }
          }),
      }),
    )
    .min(1)
    .max(10),
});
export const statusOptions = [
  "Dijadwalkan",
  "Dalam perbaikan",
  "Sudah diperbaiki",
  "Pembaruan tersedia",
] as const;
export const noticeSchema = z.object({
  status: z.enum(statusOptions),
  notes: z.string().trim().min(5).max(800),
  version: z.string().max(32),
  id: z.string().uuid(),
});
export async function publication(kind: "bio" | "release") {
  try {
    const { data } = await createAdminClient()
      .from("platform_publications")
      .select("payload")
      .eq("kind", kind)
      .maybeSingle();
    return data?.payload;
  } catch {
    return null;
  }
}
export async function getBio() {
  const saved = bioSchema.safeParse(await publication("bio"));
  if (saved.success) return saved.data;
  const phone = (
    (await getMarketingSettings())?.sales_whatsapp ||
    getSupportWhatsApp() ||
    process.env.SUPER_ADMIN_WHATSAPP ||
    ""
  )
    .replace(/\D/g, "")
    .replace(/^0/, "62");
  const links: z.infer<typeof bioSchema>["links"] = [
    {
      label: "Web resmi OMZETARA",
      icon: "Globe",
      url: "https://omzetara.biz.id",
    },
    {
      label: "@omzetara.id",
      icon: "Instagram",
      url: "https://www.instagram.com/omzetara.id/",
    },
  ];
  if (phone)
    links.push({
      label: "WhatsApp Admin OMZETARA",
      icon: "MessageCircle",
      url: "https://wa.me/" + phone,
    });
  return { title: "OMZETARA", text: "Urusan jualan, beres.", links };
}
