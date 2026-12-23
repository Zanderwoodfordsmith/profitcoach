import {
  coachClientsTabItems,
  contentHubPages,
  getCallsTabItems,
  winClientsTabItems,
} from "@/components/layout/dashboardNavItems";
import { BLUEPRINT_PAGES } from "@/lib/practiceKnowledge/blueprint";

/**
 * The places in the app a Support chat can be about (5 Nov), so the coach gets
 * one button to open it beside the chat. A fixed list: the AI picks from it
 * and BCA picks from it, so a link can't point nowhere.
 *
 * Get Calls, Win Clients and Keep Clients come from the sidebar's own tabs
 * (15 Dec), so a new tab such as Newsletter is in the list without anyone
 * remembering to add it.
 */
export const CHAT_PAGE_GROUPS = [
  "My Blueprint",
  "Get Calls",
  "Win Clients",
  "Keep Clients",
  "Academy",
  "Settings",
] as const;

export type ChatPageGroup = (typeof CHAT_PAGE_GROUPS)[number];

export type ChatPage = {
  path: string;
  /** Where it sits in the app, for the picker. */
  group: ChatPageGroup;
  name: string;
  /** The button beside the chat's X. */
  button: string;
  /** What's there, for the AI. */
  about: string;
};

const BLUEPRINT_ABOUT: Record<string, string> = {
  about: "the coach's own story, results, voice, hours and practice set-up; the one page they fill in",
  market: "who the coach helps: ideal client, market, niche",
  linkedin: "the coach's LinkedIn profile wording: headline, About, banner",
  offer: "the coach's offer, price, packages",
};

/** More for the AI than a tab's hover line, where that line alone is too thin to pick by. */
const TAB_ABOUT: Record<string, string> = {
  "/coach/contacts": "the lead lists, how BCA found them, importing from Sales Navigator",
  "/coach/campaigns": "LinkedIn campaigns: the messages BCA writes for the coach (connection notes, follow-ups), sending, pausing, results",
  "/coach/conversations": "LinkedIn replies and conversations with prospects",
  "/coach/calls": "booked sales calls with prospects, booking page, recordings",
  "/coach/content-hub": "the Content tab: posts, newsletter, lead magnets and the toolkit in one place",
  "/coach/content": "writing and scheduling LinkedIn posts",
  "/coach/newsletters": "the coach's LinkedIn newsletter: writing, editing and checking issues, their headings and covers",
  "/coach/lead-magnets": "the coach's BOSS Score sign-up page (scorecard) and other pages people sign up on",
  "/coach/pipeline": "the people they're talking to and where each one is up to",
  "/coach/scripts": "sales call scripts",
  "/coach/clients": "the coach's clients, keeping clients",
  "/coach/boss-pro": "the BOSS Scores and reports of the coach's clients",
};

type Tab = { href: string; label: string; description?: string; iconOnly?: boolean; adminOnly?: boolean; adminPreview?: boolean };

/** The tabs coaches can see in one sidebar section. */
function tabPages(group: ChatPageGroup, tabs: Tab[]): ChatPage[] {
  return tabs
    .filter((tab) => !tab.iconOnly && !tab.adminOnly && !tab.adminPreview)
    .map((tab) => ({
      path: tab.href,
      group,
      name: tab.label,
      button: `Open ${tab.label}`,
      about: TAB_ABOUT[tab.href] ?? tab.description ?? tab.label,
    }));
}

export const CHAT_PAGES: ChatPage[] = [
  ...BLUEPRINT_PAGES.filter((page) => BLUEPRINT_ABOUT[page.slug]).map(
    (page): ChatPage => ({
      path: page.href,
      group: "My Blueprint",
      name: page.title,
      button: `Open ${page.title} page`,
      about: `My Blueprint page: ${BLUEPRINT_ABOUT[page.slug]}`,
    })
  ),
  ...tabPages("Get Calls", getCallsTabItems("/coach")),
  ...tabPages("Get Calls", contentHubPages("/coach")),
  ...tabPages("Win Clients", winClientsTabItems("/coach")),
  ...tabPages("Keep Clients", coachClientsTabItems("/coach")),
  { path: "/coach/community", group: "Academy", name: "Community", button: "Open Community", about: "community posts and members" },
  { path: "/coach/academy/classroom", group: "Academy", name: "Classroom", button: "Open Classroom", about: "Academy lessons and courses, and the Vault" },
  { path: "/coach/community/calls", group: "Academy", name: "Academy Calls", button: "Open Academy Calls", about: "the Academy calendar: live calls, trainings, community events and recordings" },
  { path: "/coach/academy/resources", group: "Academy", name: "Resources", button: "Open Resources", about: "templates, sheets and guides" },
  {
    path: "/coach/settings?tab=integrations",
    group: "Settings",
    name: "Integrations",
    button: "Open Integrations",
    about: "Settings → Integrations: connect LinkedIn, email and calendar accounts",
  },
  {
    path: "/coach/settings?tab=profile",
    group: "Settings",
    name: "Your profile",
    button: "Open your profile",
    about: "Settings → Profile: name, email address, password, photo",
  },
  {
    path: "/coach/settings?tab=billing",
    group: "Settings",
    name: "Billing",
    button: "Open Billing",
    about: "Settings → Billing: card, invoices, payments",
  },
  { path: "/coach/membership", group: "Settings", name: "Membership", button: "Open Membership", about: "membership plans, upgrading, what each plan includes" },
];

/** The listed page for a saved link, or null. */
export function chatPageFor(path: string | null | undefined): ChatPage | null {
  if (!path) return null;
  if (CONVERSATION_PATH.test(path)) {
    return {
      path,
      group: "Get Calls",
      name: "A conversation",
      button: "Open the conversation",
      about: "one of the coach's conversations with a prospect",
    };
  }
  if (CAMPAIGN_PATH.test(path)) {
    return { path, group: "Get Calls", name: "A campaign", button: "Open the campaign", about: "one of the coach's LinkedIn campaigns" };
  }
  return CHAT_PAGES.find((page) => page.path === path) ?? null;
}

/** One campaign in Get Calls (7 Dec): Ava tells the coach it's ready to check in a chat about exactly that one. */
const CAMPAIGN_PATH = /^\/coach\/campaigns\/[0-9a-f-]{36}$/i;

/**
 * One of the coach's conversations with a prospect (16 Nov, job 224): BCA starts
 * a chat about a reply, and the chat's button opens that conversation.
 */
const CONVERSATION_PATH = /^\/coach\/conversations\?conversation=[0-9a-f-]{36}$/i;

export function conversationChatPath(conversationId: string): string {
  return `/coach/conversations?conversation=${conversationId}`;
}

/** The conversation a chat path points at, or null. */
export function conversationIdOfChatPath(path: string | null | undefined): string | null {
  if (!path || !CONVERSATION_PATH.test(path)) return null;
  return path.split("=")[1] ?? null;
}

/** What to call the page you're on, for "New chat about …". */
export function chatPageName(path: string): string {
  const page = chatPageFor(path) ?? chatPageFor(path.split("?")[0]);
  if (!page) return "this page";
  return CONVERSATION_PATH.test(path) ? "this conversation" : CAMPAIGN_PATH.test(path) ? "this campaign" : page.name;
}
