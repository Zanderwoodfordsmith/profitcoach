/**
 * Session-only “last Get Clients tab” for the sidebar hub link.
 * Stores an allowlisted tab key — never a freeform path. Scripts also keeps
 * which script was open ("script/review"), so coaches don't lose their place.
 */

import { isClientRecordPath } from "@/lib/campaigns/hubView";

export type HubPrefix = "/coach" | "/admin";

export type GetClientsLastTabKey =
  | "today"
  | "contacts"
  | "campaigns"
  | "lead-magnets"
  | "conversations"
  | "calls"
  | "prospects"
  | "script"
  | "call-practice"
  | "content"
  | "content-hub"
  | "newsletters"
  | "links"
  | "toolkit"
  | "scoreboard";

export const GET_CLIENTS_LAST_TAB_KEYS: readonly GetClientsLastTabKey[] = [
  "today",
  "contacts",
  "campaigns",
  "lead-magnets",
  "conversations",
  "calls",
  "prospects",
  "script",
  "call-practice",
  "content",
  "content-hub",
  "newsletters",
  "links",
  "toolkit",
  "scoreboard",
] as const;

const LAST_TAB_KEY_SET = new Set<string>(GET_CLIENTS_LAST_TAB_KEYS);

export const GET_CLIENTS_LAST_TAB_STORAGE_PREFIX = "pc-get-clients-last-tab";

/** Keep in sync with the Get Calls and Win Clients tab hrefs (`getClientsTabItems`). */
const TAB_HREF: Record<GetClientsLastTabKey, (prefix: HubPrefix) => string> = {
  today: (prefix) => `${prefix}/today`,
  contacts: (prefix) => `${prefix}/contacts`,
  campaigns: (prefix) => `${prefix}/campaigns`,
  "lead-magnets": (prefix) => `${prefix}/lead-magnets`,
  conversations: (prefix) => `${prefix}/conversations`,
  calls: (prefix) => `${prefix}/calls`,
  prospects: (prefix) => `${prefix}/pipeline`,
  script: (prefix) => `${prefix}/scripts`,
  "call-practice": (prefix) => `${prefix}/call-practice`,
  content: (prefix) => `${prefix}/content`,
  "content-hub": (prefix) => `${prefix}/content-hub`,
  newsletters: (prefix) => `${prefix}/newsletters`,
  links: (prefix) => `${prefix}/toolkit/links`,
  toolkit: (prefix) => `${prefix}/toolkit`,
  scoreboard: (prefix) => `${prefix}/scoreboard`,
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function navPrefixFromPathname(pathname: string): HubPrefix | null {
  if (pathname.startsWith("/admin")) return "/admin";
  if (pathname.startsWith("/coach")) return "/coach";
  return null;
}

export function getClientsHubHomeHref(prefix: HubPrefix): string {
  return TAB_HREF.conversations(prefix);
}

export function hrefForGetClientsLastTab(
  prefix: HubPrefix,
  key: GetClientsLastTabKey
): string {
  return TAB_HREF[key](prefix);
}

export function getClientsLastTabKeyForPathname(
  pathname: string
): GetClientsLastTabKey | null {
  const prefix = navPrefixFromPathname(pathname);
  if (!prefix) return null;
  const path = (pathname.split("?")[0] ?? pathname).replace(/\/$/, "") || pathname;
  if (isClientRecordPath(path)) return null;
  const ranked = GET_CLIENTS_LAST_TAB_KEYS.map((key) => ({
    key,
    href: TAB_HREF[key](prefix),
  })).sort((a, b) => b.href.length - a.href.length);

  for (const { key, href } of ranked) {
    if (path === href || path.startsWith(`${href}/`)) return key;
  }
  return null;
}

function storageKey(prefix: HubPrefix): string {
  return `${GET_CLIENTS_LAST_TAB_STORAGE_PREFIX}:${prefix}`;
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

/** "review" for /coach/scripts/review; null on the overview and everywhere else. */
function scriptSlugForPathname(pathname: string): string | null {
  return pathname.split("?")[0]?.match(/^\/(?:coach|admin)\/scripts\/([a-z0-9-]+)\/?$/)?.[1] ?? null;
}

function parseStoredKey(raw: string | null): GetClientsLastTabKey | null {
  if (!raw) return null;
  return LAST_TAB_KEY_SET.has(raw) ? (raw as GetClientsLastTabKey) : null;
}

/** Writes the current tab when `pathname` is a Get Clients tab (including nested). */
export function rememberGetClientsLastTab(
  pathname: string,
  storage: StorageLike | null = defaultStorage()
): GetClientsLastTabKey | null {
  const prefix = navPrefixFromPathname(pathname);
  const key = getClientsLastTabKeyForPathname(pathname);
  if (!prefix || !key) return key;
  if (!storage) return key;
  try {
    const script = key === "script" ? scriptSlugForPathname(pathname) : null;
    storage.setItem(storageKey(prefix), script ? `script/${script}` : key);
  } catch {
    /* private mode / quota */
  }
  return key;
}

/** Last tab this session, or Conversations. Always an allowlisted app path. */
export function readGetClientsLastTabHref(
  prefix: HubPrefix,
  storage: StorageLike | null = defaultStorage()
): string {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(storageKey(prefix)) ?? null;
  } catch {
    raw = null;
  }
  const script = raw?.match(/^script\/([a-z0-9-]+)$/)?.[1];
  if (script) return `${TAB_HREF.script(prefix)}/${script}`;
  const key = parseStoredKey(raw);
  if (!key) return getClientsHubHomeHref(prefix);
  return hrefForGetClientsLastTab(prefix, key);
}

/**
 * Same idea for My Blueprint (last blueprint page), Keep Clients (last tab)
 * and the Academy (last page, down to the lesson or post). Stored values are
 * paths, but only ones that map back to themselves through
 * {@link toolsHubPageForPathname} are ever returned.
 */
export type RememberedToolsHub = "blueprint" | "keep-clients" | "academy";

const BLUEPRINT_BASE: Record<HubPrefix, string> = {
  "/coach": "/coach/blueprint",
  "/admin": "/admin/blueprint/coach",
};

/** Keep in sync with `coachClientsTabItems` hrefs. */
const KEEP_CLIENTS_TABS = ["clients", "boss-pro", "playbooks", "profit-levers", "simulator"];

const TOOLS_HUB_STORAGE_PREFIX: Record<RememberedToolsHub, string> = {
  blueprint: "pc-blueprint-last-page",
  "keep-clients": "pc-keep-clients-last-tab",
  academy: "pc-academy-last-page",
};

/** Academy pages live under these roots; admin's lesson archive does not count. */
const ACADEMY_ROOTS = ["community", "academy"];
const ADMIN_ACADEMY_EXCLUDED = "/admin/academy/archive";

export function toolsHubHomeHref(hub: RememberedToolsHub, prefix: HubPrefix): string {
  if (hub === "blueprint") return BLUEPRINT_BASE[prefix];
  if (hub === "academy") return `${prefix}/community`;
  return `${prefix}/clients`;
}

/** The page to come back to for `pathname`, or null when it is outside the hub. */
export function toolsHubPageForPathname(
  hub: RememberedToolsHub,
  pathname: string
): string | null {
  const prefix = navPrefixFromPathname(pathname);
  if (!prefix) return null;
  const path = (pathname.split("?")[0] ?? pathname).replace(/\/$/, "");
  if (hub === "blueprint") {
    const base = BLUEPRINT_BASE[prefix];
    if (path === base) return base;
    if (!path.startsWith(`${base}/`)) return null;
    const slug = path.slice(base.length + 1).split("/")[0] ?? "";
    // These left the Blueprint (7 Dec): never come back to one of them.
    if (["lists", "campaigns", "content", "sales"].includes(slug)) return null;
    return /^[a-z0-9-]+$/.test(slug) ? `${base}/${slug}` : null;
  }
  if (hub === "academy") {
    if (path === ADMIN_ACADEMY_EXCLUDED || path.startsWith(`${ADMIN_ACADEMY_EXCLUDED}/`)) {
      return null;
    }
    const inside = ACADEMY_ROOTS.some((root) => {
      const href = `${prefix}/${root}`;
      return path === href || path.startsWith(`${href}/`);
    });
    if (!inside) return null;
    const segments = path.slice(1).split("/");
    return segments.every((s) => /^[A-Za-z0-9_-]+$/.test(s)) ? path : null;
  }
  for (const tab of KEEP_CLIENTS_TABS) {
    const href = `${prefix}/${tab}`;
    if (path === href || path.startsWith(`${href}/`)) return href;
  }
  return null;
}

/** Writes the current page when `pathname` is inside the hub. */
export function rememberToolsHubPage(
  hub: RememberedToolsHub,
  pathname: string,
  storage: StorageLike | null = defaultStorage()
): void {
  const prefix = navPrefixFromPathname(pathname);
  const page = toolsHubPageForPathname(hub, pathname);
  if (!prefix || !page || !storage) return;
  try {
    storage.setItem(`${TOOLS_HUB_STORAGE_PREFIX[hub]}:${prefix}`, page);
  } catch {
    /* private mode / quota */
  }
}

/** Last page this session, or the hub's home. Always an allowlisted app path. */
export function readToolsHubPageHref(
  hub: RememberedToolsHub,
  prefix: HubPrefix,
  storage: StorageLike | null = defaultStorage()
): string {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(`${TOOLS_HUB_STORAGE_PREFIX[hub]}:${prefix}`) ?? null;
  } catch {
    raw = null;
  }
  if (raw && raw.startsWith(`${prefix}/`) && toolsHubPageForPathname(hub, raw) === raw) {
    return raw;
  }
  return toolsHubHomeHref(hub, prefix);
}
