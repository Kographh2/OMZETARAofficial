import "server-only";
import nodemailer from "nodemailer";
import { z } from "zod";
import { getSalesWhatsAppNumber, getRootDomain } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";
import { mail } from "./content";
export const hosts = [
  "smtp.gmail.com",
  "smtp-relay.brevo.com",
  "smtp.resend.com",
  "smtp.mailgun.org",
  "smtp.sendgrid.net",
  "smtp.office365.com",
  "smtp.zoho.com",
  "smtp.hostinger.com",
  "smtp.postmarkapp.com",
] as const;
export const senderSchema = z.object({
  host: z.enum(hosts),
  sender: mail,
  credentials: z.object({
    port: z.union([z.literal(465), z.literal(587)]),
    user: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(512),
  }),
});
export function transport(input: z.infer<typeof senderSchema>) {
  const { host, credentials: c } = input;
  return nodemailer.createTransport({
    host,
    port: c.port,
    secure: c.port === 465,
    requireTLS: true,
    auth: { user: c.user, pass: c.password },
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 10000,
  });
}
export async function details() {
  const { data, error } = await createAdminClient()
    .from("platform_settings")
    .select("growth_months,sales_whatsapp,support_email")
    .eq("id", 1)
    .single();
  const phone = (data?.sales_whatsapp || getSalesWhatsAppNumber() || "")
    .replace(/\D/g, "")
    .replace(/^0/, "62");
  if (error || !/^\d{9,15}$/.test(phone)) return null;
  return {
    months: Number(data.growth_months) || 0,
    phone,
    root: getRootDomain() || "omzetara.biz.id",
    reply: mail.safeParse(data.support_email).data,
  };
}
