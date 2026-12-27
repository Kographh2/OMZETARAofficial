import type { MetadataRoute } from "next";
import { origin, preview } from "@/lib/public-search";

export default function robots(): MetadataRoute.Robots {
  if (preview) return { rules: { userAgent: "*", disallow: "/" } };
  // Wildcard rules include Googlebot, Bingbot and OAI-SearchBot.
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/v1/", "/auth/", "/health", "/downloads/"],
    },
    sitemap: origin + "/sitemap.xml",
  };
}
