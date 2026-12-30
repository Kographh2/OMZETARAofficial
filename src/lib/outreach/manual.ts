import { z } from "zod";
import { mail, offer, safeText } from "./content";

export function manualLetter(
  raw: unknown,
  config: { root: string; months: number; phone: string; reply?: string },
  base: string,
) {
  const lead = z
    .object({ email: mail, business: safeText, optout: z.string().uuid() })
    .safeParse(raw);
  if (!lead.success) return null;
  const { business, email, optout } = lead.data;
  const text = offer({
    ...config,
    business,
    reply: config.reply || "Balas email ini",
  });
  return {
    email,
    subject: text.subject,
    body: text.body,
    footer:
      "Berhenti menerima penawaran OMZETARA: " +
      new URL("/api/outreach/stop/" + optout, base).href,
  };
}

export function composeUrl(draft: {
  email: string;
  subject: string;
  body: string;
  footer: string;
}) {
  const subject = draft.subject.replace(/[\r\n]/g, " ").trim();
  const body = (draft.body.trim() + "\n\n" + draft.footer).replace(
    /\r?\n/g,
    "\r\n",
  );
  return (
    "mailto:" +
    encodeURIComponent(mail.parse(draft.email)).replace("%40", "@") +
    "?subject=" +
    encodeURIComponent(subject) +
    "&body=" +
    encodeURIComponent(body)
  );
}
