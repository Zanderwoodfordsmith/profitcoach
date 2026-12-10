/**
 * Coach-facing routes that exist but are not released yet.
 * Admins on the admin surface may use them (tabs show subtle/locked).
 * Coaches — and admins “View as coach” — are redirected.
 */

const CLIENT_WORKSPACE_PATH =
  /^\/coach\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|\?|$)/i;

/**
 * The client page (job 87, released with job 60). While this is false coaches
 * keep the old Clients list, which edits in the row. Set it to true and they get
 * the new dashboard and can open each client's page.
 */
export const CLIENT_PAGE_RELEASED: boolean = false;

export type AdminPreviewCoachRoute = {
  /** Exact prefix match via startsWith, unless `match` is set. */
  prefix?: string;
  match?: (pathname: string) => boolean;
  fallback: string;
};

export const ADMIN_PREVIEW_COACH_ROUTES: AdminPreviewCoachRoute[] = [
  { prefix: "/coach/first-campaign", fallback: "/coach/pipeline" },
  { prefix: "/coach/ideal-client", fallback: "/coach/pipeline" },
  { prefix: "/coach/funnel-analyzer", fallback: "/coach/pipeline" },
  { prefix: "/coach/message-generator", fallback: "/coach/pipeline" },
  { prefix: "/coach/linkedin-profile", fallback: "/coach/pipeline" },
  { prefix: "/coach/clients/coaching", fallback: "/coach/clients" },
  { prefix: "/coach/profit-levers", fallback: "/coach/clients" },
  { prefix: "/coach/proposals", fallback: "/coach/scripts" },
  { prefix: "/coach/welcome-packs", fallback: "/coach/clients" },
  {
    match: (pathname) => !CLIENT_PAGE_RELEASED && CLIENT_WORKSPACE_PATH.test(pathname),
    fallback: "/coach/clients",
  },
];

export function adminPreviewCoachRouteForPath(
  pathname: string | null
): AdminPreviewCoachRoute | null {
  if (!pathname || !pathname.startsWith("/coach/")) return null;
  return (
    ADMIN_PREVIEW_COACH_ROUTES.find((route) => {
      if (route.match) return route.match(pathname);
      if (route.prefix) {
        return (
          pathname === route.prefix || pathname.startsWith(`${route.prefix}/`)
        );
      }
      return false;
    }) ?? null
  );
}
