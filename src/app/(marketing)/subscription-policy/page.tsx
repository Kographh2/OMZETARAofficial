import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal-page";
import { legalDocuments } from "@/content/legal";

const doc = legalDocuments["subscription-policy"];

export const metadata: Metadata = {
  title: doc?.title ?? "Dokumen Legal",
  description: doc?.summary,
};

export default function Page() {
  if (!doc) notFound();
  return <LegalPage document={doc} />;
}
