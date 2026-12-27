import { pageMetadata } from "@/lib/public-search";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal-page";
import { legalDocuments } from "@/content/legal";

const doc = legalDocuments["data-processing"];

export const metadata = pageMetadata("/data-processing");

export default function Page() {
  if (!doc) notFound();
  return <LegalPage document={doc} />;
}
