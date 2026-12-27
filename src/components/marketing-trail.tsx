import Link from "next/link";
import { origin } from "@/lib/public-search";
import { SearchJson } from "./search-json";

export function MarketingTrail({
  label,
  guide = false,
}: {
  label: string;
  guide?: boolean;
}) {
  const parents = [{ name: "OMZETARA", item: origin + "/" }];
  if (guide) parents.push({ name: "Panduan", item: origin + "/panduan" });
  return (
    <nav
      aria-label="Jejak halaman"
      className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted"
    >
      <SearchJson
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [...parents, { name: label }].map((entry, i) => ({
            "@type": "ListItem",
            position: i + 1,
            ...entry,
          })),
        }}
      />
      {parents.map(({ item, name }) => (
        <span key={item} className="inline-flex items-center gap-2">
          <Link
            className="font-medium hover:text-accent hover:underline"
            href={item}
          >
            {name}
          </Link>
          <span aria-hidden>›</span>
        </span>
      ))}
      <span aria-current="page">{label}</span>
    </nav>
  );
}
