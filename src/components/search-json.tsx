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
            logo: {
              "@type": "ImageObject",
              url: origin + "/icons/icon-512.png",
              width: 512,
              height: 512,
            },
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
            alternateName: "omzetara.biz.id",
            url: origin + "/",
            inLanguage: "id-ID",
            publisher: brand,
          },
          {
            "@type": "WebPage",
            "@id": origin + "/#home",
            name: "OMZETARA – " + publicPages["/"][0],
            url: origin + "/",
            isPartOf: { "@id": origin + "/#website" },
            mainEntity: { "@id": origin + "/#kasir" },
            description: publicPages["/"][1],
            inLanguage: "id-ID",
          },
          {
            "@type": "SoftwareApplication",
            "@id": origin + "/#kasir",
            name: "OMZETARA Kasir",
            applicationCategory: "BusinessApplication",
            featureList: [
              "Kasir tunai dan QRIS",
              "Pemesanan mandiri dengan QR",
              "Laporan laba harian",
              "Pengelolaan stok dan resep",
            ],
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
