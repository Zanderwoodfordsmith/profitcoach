import type { CoachFeature } from "@/lib/coachAccess/tiers";

/**
 * Full-page gated routes. When a coach lacks the feature we show a
 * context-relevant upgrade gate (page shown blurred/greyed with a modal in the
 * middle) instead of hiding or redirecting. Copy is per-route so the modal
 * speaks to what they opened.
 *
 * Order matters: more specific prefixes must come before their parents
 * (e.g. the calendar entry before the community feed entry).
 */
export type GatedRoute = {
  prefix: string;
  feature: CoachFeature;
  title: string;
  description: string;
};

export const GATED_ROUTES: GatedRoute[] = [
  {
    prefix: "/coach/community/calendar",
    feature: "calendar.momentum_only",
    title: "Community calendar",
    description:
      "See and book every live call, workshop and momentum session in one calendar. Membership keeps you plugged into the room.",
  },
  {
    prefix: "/coach/community",
    feature: "community.feed",
    title: "The community",
    description:
      "The community feed is where coaches share wins, ask questions and get support daily. Membership keeps you in the conversation.",
  },
  {
    prefix: "/coach/first-campaign",
    feature: "nav.marketing",
    title: "First Campaign",
    description:
      "A guided setup that takes you from LinkedIn import to ICP, avatar, messages, and a starter list of named prospects.",
  },
  {
    prefix: "/coach/ideal-client",
    feature: "nav.marketing",
    title: "Ideal Client Selector",
    description:
      "Import your LinkedIn, pick who you help first, then lock the Ideal Client Profile and Avatar.",
  },
  {
    prefix: "/coach/campaigns",
    feature: "nav.marketing",
    title: "Campaigns",
    description:
      "Run LinkedIn outreach campaigns that start conversations and book calls, without leaving Profit Coach.",
  },
  {
    prefix: "/coach/pipeline",
    feature: "nav.marketing",
    title: "Pipeline",
    description:
      "See every prospect on a simple board — who’s new, who’s in calls, and who needs a follow-up.",
  },
  {
    prefix: "/coach/scripts",
    feature: "nav.marketing",
    title: "Scripts",
    description:
      "Every script for your calls with owners, from first contact to the close, with a pitch written around what each owner tells you.",
  },
  {
    prefix: "/coach/call-practice",
    feature: "nav.marketing",
    title: "Call Practice",
    description: "Practise your sales calls out loud and get a score.",
  },
  {
    prefix: "/coach/calls",
    feature: "nav.marketing",
    title: "Calls",
    description:
      "See and manage your booked calls in one place, so your calendar and pipeline stay in sync.",
  },
  {
    prefix: "/coach/toolkit/links",
    feature: "nav.marketing",
    title: "Links",
    description:
      "Copy and send your assessments, booking pages, reports, and socials from one place.",
  },
  {
    prefix: "/coach/toolkit",
    feature: "nav.marketing",
    title: "Toolkit",
    description:
      "The 90-day brochure from your Blueprint, plus posts, banners and print files with your name and QR code.",
  },
  {
    prefix: "/coach/links",
    feature: "nav.marketing",
    title: "Links",
    description:
      "Copy and send your assessments, booking pages, reports, and socials from one place.",
  },
  {
    prefix: "/coach/funnel-analyzer",
    feature: "nav.marketing",
    title: "Funnel Analyzer",
    description:
      "See where prospects drop off and where the money is, so you can fix the weak point instead of guessing.",
  },
  {
    prefix: "/coach/funnel-settings",
    feature: "nav.marketing",
    title: "Lead magnets",
    description:
      "Share Boss Score and Boss Pro, set your public URL, and edit the sequences that follow them.",
  },
  {
    prefix: "/coach/lead-magnets",
    feature: "nav.marketing",
    title: "Lead Magnets",
    description:
      "Share your Boss Score and Boss Score Pro assessments, and edit the sequences that follow them, from Campaigns.",
  },
  {
    prefix: "/coach/message-generator",
    feature: "nav.marketing",
    title: "AI Message Generator",
    description:
      "Draft high-converting outreach and follow-ups in seconds, tailored to each prospect.",
  },
  {
    prefix: "/coach/linkedin-profile",
    feature: "nav.marketing",
    title: "LinkedIn Profile Optimizer",
    description:
      "Rewrite your headline, About, experience, and banner so the right owners stop and read.",
  },
  {
    prefix: "/coach/clients",
    feature: "nav.delivery",
    title: "Clients",
    description:
      "Manage your client book, delivery and progress in one place built for Profit Coaches.",
  },
  {
    prefix: "/coach/playbooks",
    feature: "nav.delivery",
    title: "Playbooks",
    description:
      "Give every client a clear, guided plan they can follow, so your delivery stays consistent and high-value.",
  },
  {
    prefix: "/coach/boss-pro",
    feature: "nav.delivery",
    title: "BOSS Score",
    description:
      "Run the BOSS diagnostic for any client to show exactly where the money is and why your fee is justified.",
  },
  {
    // A client's own pages (playbooks) under /coach/contacts/<id>.
    prefix: "/coach/contacts/",
    feature: "nav.delivery",
    title: "Contacts",
    description:
      "Keep every client and prospect organised in one CRM, without building your own tech stack.",
  },
  {
    // The Get Calls Contacts tab (job 324).
    prefix: "/coach/contacts",
    feature: "nav.marketing",
    title: "Contacts",
    description: "Everyone you know or could reach, sorted into lists you can add to campaigns.",
  },
];

export function gatedRouteForPath(pathname: string | null): GatedRoute | null {
  if (!pathname) return null;
  return GATED_ROUTES.find((route) => pathname.startsWith(route.prefix)) ?? null;
}

/* --------------------------------------------------------------------------
 * Classroom (academy) — the nav stays open to everyone, but individual
 * programmes are gated. Alumni keep a few starter programmes; the rest need
 * membership (classroom.full).
 * ------------------------------------------------------------------------ */

/** Programmes open without paid membership (alumni keep these if classroom.full is ever removed). */
export const ALUMNI_FREE_COURSE_IDS: ReadonlySet<string> = new Set([
  "coach-action-plan",
  "going-pro",
  "coach-clients",
  // Legacy id kept until bookmarks/caches clear
  "profit-coach-certification",
]);

/** Client-safe course id → title map (kept in sync with archive-hub.json). */
export const ACADEMY_COURSE_TITLES: Record<string, string> = {
  "start-here": "Start Here",
  kickstart: "Start Here",
  "coach-action-plan": "Coach Action Plan",
  "going-pro": "Going Pro",
  "get-calls": "Get Calls",
  "win-clients": "Win Clients",
  "get-clients": "Get Clients",
  "coach-clients": "Keep Clients",
  "profit-coach-certification": "Profit Coach Certification",
  "client-acquisition": "Client Acquisition",
  "client-delivery": "Client Delivery",
  "profit-coach-system": "Keep Clients",
  "profit-coach-os": "Profit Coach OS",
  "profit-brand-framework": "PROFIT Brand & Framework",
  "not-in-classroom": "Archive",
  stryvx: "StryvX",
  books: "Books & Talks",
  "how-to": "How To",
  "coach-talks": "From our coaches",
};

const ACADEMY_RESERVED_SEGMENTS = new Set([
  "classroom",
  "compass",
  "vault",
  "archive",
  "programs",
  "simplified",
  "resources",
  "weekly-focus",
]);

/**
 * Extract the academy course id from a coach academy path, if any.
 *
 * Hub segments nest the course one level deeper
 * (`/coach/academy/classroom/going-pro/...`), so skip past them.
 */
export function academyCourseIdFromPath(
  pathname: string | null
): string | null {
  const prefix = "/coach/academy/";
  if (!pathname?.startsWith(prefix)) return null;

  for (const segment of pathname.slice(prefix.length).split("/").slice(0, 2)) {
    if (!segment) continue;
    const courseId = decodeURIComponent(segment);
    if (!ACADEMY_RESERVED_SEGMENTS.has(courseId)) return courseId;
  }
  return null;
}

/** True when a programme is locked for a coach with the given feature check. */
export function academyCourseLocked(
  courseId: string,
  hasFeature: (feature: CoachFeature) => boolean
): boolean {
  if (hasFeature("classroom.full")) return false;
  return !ALUMNI_FREE_COURSE_IDS.has(courseId);
}
