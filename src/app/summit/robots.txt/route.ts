import { SUMMIT_DOMAIN } from "@/components/summit/data";

/** robots.txt for summitbusinesses.com (next.config.ts serves it at /robots.txt on that domain). */
export function GET() {
  const body = SUMMIT_DOMAIN
    ? `User-agent: *\nAllow: /\n\nSitemap: https://${SUMMIT_DOMAIN}/sitemap.xml\n`
    : "User-agent: *\nDisallow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
