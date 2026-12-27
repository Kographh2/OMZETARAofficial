import { pageMetadata } from "@/lib/public-search";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal-page";
import { legalDocuments } from "@/content/legal";

const doc = legalDocuments["acceptable-use"];

export const metadata = pageMetadata("/acceptable-use");

export default function Page() {
  if (!doc) notFound();
  return <LegalPage document={doc} />;
}
