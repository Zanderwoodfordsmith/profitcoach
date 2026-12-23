import type { MetadataRoute } from "next";
import { SUMMIT_DOMAIN } from "@/components/summit/data";
import { getCaseStudies } from "@/lib/summit/content";

/**
 * John's sitemap. On summitbusinesses.com it's served at /sitemap.xml (next.config.ts); before the switch-over it
 * lists nothing, since the preview pages are noindex.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SUMMIT_DOMAIN) return [];
  const base = `https://${SUMMIT_DOMAIN}`;
  const pages = ["", "/about", "/how-it-works", "/constraint-call", "/case-studies"];
  return [
    ...pages.map((p) => ({ url: `${base}${p}`, changeFrequency: "monthly" as const, priority: p === "" ? 1 : 0.8 })),
    ...getCaseStudies().map((c) => ({ url: `${base}/case-studies/${c.slug}`, priority: 0.7 })),
  ];
}
