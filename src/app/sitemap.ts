import type { MetadataRoute } from "next";
import { origin, policies, preview, publicPages } from "@/lib/public-search";

export default function sitemap(): MetadataRoute.Sitemap {
  if (preview) return [];
  return [
    ...Object.keys(publicPages),
    ...policies.map((slug) => "/" + slug),
  ].map((path) => ({ url: origin + path }));
}
