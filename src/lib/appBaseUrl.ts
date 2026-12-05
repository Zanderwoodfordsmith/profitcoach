/**
 * Canonical app origin for links in emails, webhooks, and redirects.
 */
export function getAppBaseUrl(request?: Request): string {
  const fromEnv =
    process.env.APP_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_BASE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  if (request) {
    return new URL(request.url).origin;
  }

  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "")}`;

  return "http://localhost:3000";
}

/** Live site. Links that reach real people fall back to this when local. */
export const PUBLIC_APP_ORIGIN = "https://www.theprofitcoach.com" as const;

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname.endsWith(".local")
  );
}

/**
 * Origin for links that leave the app: emails to members and prospects, and
 * share links people copy and send. Never localhost, so replying from a local
 * dev server still sends working links. Set PUBLIC_APP_BASE_URL to override.
 */
export function getPublicAppBaseUrl(request?: Request): string {
  const override = process.env.PUBLIC_APP_BASE_URL?.trim();
  if (override) return override.replace(/\/$/, "");
  const base = getAppBaseUrl(request);
  try {
    const { hostname } = new URL(base);
    // A *.vercel.app address is one build, behind Vercel's login: never send it to people.
    if (!isLocalHostname(hostname) && !hostname.endsWith(".vercel.app")) return base;
  } catch {
    // fall through
  }
  return PUBLIC_APP_ORIGIN;
}

/**
 * Prefer the public www host. Apex theprofitcoach.com 307s to www; Google's
 * calendar fetch often fails on that redirect ("check the URL").
 */
function canonicalizeCalendarFeedBaseUrl(baseUrl: string): string {
  try {
    const url = new URL(baseUrl);
    if (url.hostname === "theprofitcoach.com") {
      url.hostname = "www.theprofitcoach.com";
    }
    return url.origin;
  } catch {
    return baseUrl.replace(/\/$/, "");
  }
}

/**
 * Public origin for calendar subscribe feeds.
 * Google/Outlook fetch the URL from their servers, so localhost never works.
 * Prefer CALENDAR_FEED_BASE_URL / NEXT_PUBLIC_APP_BASE_URL when APP_BASE_URL is local.
 */
export function getCalendarFeedBaseUrl(request?: Request): string {
  const dedicated =
    process.env.CALENDAR_FEED_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_BASE_URL?.trim();
  if (dedicated) return canonicalizeCalendarFeedBaseUrl(dedicated);

  const base = getAppBaseUrl(request);
  try {
    if (!isLocalHostname(new URL(base).hostname)) {
      return canonicalizeCalendarFeedBaseUrl(base);
    }
  } catch {
    // fall through
  }

  // Local APP_BASE_URL (common in .env.local) — still return it so the UI can
  // warn / offer download; remote clients cannot fetch it.
  return base.replace(/\/$/, "");
}
