import { origin, publicPages } from "@/lib/public-search";

export function SearchJson({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export function ProductIdentity() {
  const brand = { "@id": origin + "/#organization" };
  return (
    <SearchJson
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            ...brand,
            "@type": "Organization",
            name: "OMZETARA",
            url: origin + "/",
            logo: origin + "/icons/icon-512.png",
            sameAs: ["https://www.instagram.com/omzetara.id/"],
            contactPoint: {
              "@type": "ContactPoint",
              contactType: "customer support",
              url: origin + "/contact",
              availableLanguage: "id",
            },
          },
          {
            "@type": "WebSite",
            "@id": origin + "/#website",
            name: "OMZETARA",
            url: origin + "/",
            inLanguage: "id-ID",
            publisher: brand,
          },
          {
            "@type": "SoftwareApplication",
            "@id": origin + "/#kasir",
            name: "OMZETARA Kasir",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Windows",
            url: origin + "/",
            installUrl: origin + "/download",
            description: publicPages["/"][1],
            publisher: brand,
            inLanguage: "id-ID",
          },
        ],
      }}
    />
  );
}
