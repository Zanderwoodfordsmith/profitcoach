/**
 * Contacts, Campaigns and Lead Magnets are one screen at three addresses
 * (job 324): the shared layout keeps it mounted, so switching never reloads.
 */
export type CampaignsHubView = "pool" | "campaigns" | "magnets";

const SEGMENT_VIEW: Record<string, CampaignsHubView> = {
  contacts: "pool",
  campaigns: "campaigns",
  "lead-magnets": "magnets",
};

/** The view for one of the three list pages, or null for anything else (a campaign, a magnet). */
export function campaignsHubViewForPath(pathname: string | null | undefined): CampaignsHubView | null {
  const match = pathname?.match(/^\/(?:coach|admin)\/(contacts|campaigns|lead-magnets)\/?$/);
  return match ? SEGMENT_VIEW[match[1]!] ?? null : null;
}

/**
 * A client's own pages (playbooks) live under /coach/contacts/<id>; they are not the Contacts tab.
 * /coach/contacts/find is Find Leads, which is.
 */
export function isClientRecordPath(pathname: string | null | undefined): boolean {
  return /^\/coach\/contacts\/(?!find(?:\/|$))[^/]+/.test(pathname ?? "");
}
