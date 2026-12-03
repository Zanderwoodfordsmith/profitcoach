/**
 * John McCarthy's site (Summit Business, roadmap job 328) is a local preview until it's released:
 * production 404s unless SUMMIT_SITE_LIVE=1.
 */
export function summitMode() {
  const production = process.env.NODE_ENV === "production";
  return {
    enabled: !production || process.env.SUMMIT_SITE_LIVE === "1",
    preview: !production,
  };
}

/** Search engines stay out until the site moves to John's own domain. */
export const summitRobots = { index: false, follow: false };
