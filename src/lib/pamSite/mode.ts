/**
 * Pam Woodford's site (roadmap job 425) is a local preview until it's released:
 * production 404s unless PAM_SITE_LIVE=1.
 */
export function pamSiteMode() {
  const production = process.env.NODE_ENV === "production";
  return {
    enabled: !production || process.env.PAM_SITE_LIVE === "1",
    preview: !production,
  };
}

/** Search engines stay out until Zander releases it. */
export const pamSiteRobots = { index: false, follow: false };
