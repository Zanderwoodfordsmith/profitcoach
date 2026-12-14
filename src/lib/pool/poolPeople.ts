import { audienceItemSourceLabel } from "@/lib/leadLists/audienceListShared";
import {
  businessNamesMatch,
  formatBusinessLabel,
  formatProspectJobTitle,
  formatProspectPersonName,
} from "@/lib/prospectDisplayFormat";
import { SALES_NAV_HEADCOUNT_BANDS } from "@/lib/salesNavigator/headcountBands";
import { IDEAL_CLIENT_TAG } from "@/lib/prospects/tagAppearance";
import { fitOption, fitRank, type FitLabel } from "@/lib/pool/fit";
import {
  POOL_OUTREACH_STATUS_OPTIONS,
  type PoolOutreachStatus,
} from "@/lib/pool/outreachStatus";

export type PoolPerson = {
  id: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  company: string | null;
  linkedin_url: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  /** Sales Nav location, e.g. "Manchester, England, United Kingdom". */
  location: string | null;
  /** Town or city parsed from the address or location. */
  city: string | null;
  /** UK postcode parsed from the address, when present. */
  postcode: string | null;
  /** Company headcount band, e.g. "11-50". */
  team_size: string | null;
  /** LinkedIn Open Profile from Sales Nav import. */
  open_profile: boolean | null;
  /** Prospect has LinkedIn Premium from Sales Nav import. */
  linkedin_premium: boolean | null;
  /** Lead industry, or the Google Maps category when industry is blank. */
  industry: string | null;
  place_id: string | null;
  source: string;
  created_at: string | null;
  /** Position in the Sales Nav search it came from. 0 = best match. */
  source_rank?: number | null;
  /** When that import landed. Newer imports sort first. */
  source_ranked_at?: string | null;
  tags: string[];
  /** Good, OK or Bad (job 278): Ava's call or a person's. Null until checked. */
  fit?: FitLabel | null;
  /** Ava's reason, in a few words. */
  fit_why?: string | null;
  /** Who set it: Ava, or the coach or BCA ("person"). */
  fit_by?: "ava" | "person" | null;
  in_campaign: boolean;
  /** Campaigns this person is already enrolled in. */
  campaign_ids: string[];
  /** Furthest they've got with the coach on LinkedIn (job 300). Missing = not contacted. */
  outreach_status?: PoolOutreachStatus;
  /** When that status started; null when unknown. */
  outreach_status_at?: string | null;
  /** When they connected with the coach on LinkedIn; null when not connected or unknown. */
  connected_at?: string | null;
  blacklisted: boolean;
  /** Another BCA coach, or BCA's team. Campaigns leave them out. */
  bca_member?: boolean;
  /** Can enroll in at least one channel (LinkedIn, email, or WhatsApp). */
  campaignable: boolean;
  linkedinCampaignable: boolean;
  emailCampaignable: boolean;
  whatsappCampaignable: boolean;
  canFindPerson: boolean;
  /** Prospect contact from a previous open; skip the find-or-create round trip. */
  contact_id: string | null;
};

export type PoolStats = {
  total: number;
  addedLast30Days: number;
  inCampaign: number;
  notInCampaign: number;
};

export type PoolColumnKey =
  | "fit"
  | "contact_info"
  | "title"
  | "company"
  | "website"
  | "source"
  | "campaign"
  | "status"
  | "created_at"
  | "linkedin"
  | "address"
  | "headcount"
  | "city"
  | "postcode"
  | "industry"
  | "tags";

export type PoolColumnVisibility = Record<PoolColumnKey, boolean>;

export const POOL_TABLE_COLUMN_OPTIONS: Array<{
  key: PoolColumnKey;
  label: string;
}> = [
  // Default order (30 Nov): what a coach acts on first, the rarely filled ones after.
  { key: "fit", label: "Fit" },
  { key: "headcount", label: "Headcount" },
  { key: "tags", label: "Tags" },
  { key: "status", label: "Status" },
  { key: "campaign", label: "Campaign" },
  { key: "created_at", label: "Date added" },
  { key: "contact_info", label: "Contact Info" },
  { key: "source", label: "Source" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "title", label: "Title" },
  { key: "company", label: "Company" },
  { key: "website", label: "Website" },
  { key: "address", label: "Address" },
  { key: "city", label: "City" },
  { key: "postcode", label: "Postcode" },
  { key: "industry", label: "Industry" },
];

/**
 * 30 Nov: Contact Info (blank on Sales Nav imports), Source (one list per tab)
 * and LinkedIn (now an icon beside the name) hidden; Headcount shown.
 */
export const DEFAULT_POOL_COLUMN_VISIBILITY: PoolColumnVisibility = {
  fit: true,
  contact_info: false,
  title: false,
  company: false,
  website: false,
  source: false,
  campaign: true,
  status: true,
  created_at: true,
  linkedin: false,
  address: false,
  headcount: true,
  city: false,
  postcode: false,
  industry: false,
  tags: true,
};

/** 4 (30 Nov): every saved tab reset once to the new default columns and order. */
export const POOL_COLUMN_LAYOUT_VERSION = 4;

export const DEFAULT_POOL_COLUMN_ORDER: PoolColumnKey[] =
  POOL_TABLE_COLUMN_OPTIONS.map((option) => option.key);

export const ALL_POOL_COLUMN_KEYS = DEFAULT_POOL_COLUMN_ORDER;

export type PoolCampaignFilter = "all" | "in_campaign" | "not_in_campaign";
/** Where they are with the coach on LinkedIn (job 300). */
export type PoolStatusFilter = "all" | PoolOutreachStatus;
export type PoolSourceFilter = "all" | string;
export type PoolContactFilter =
  | "all"
  | "email"
  | "phone"
  | "both"
  | "none";
export type PoolLinkedInFilter = "all" | "has" | "none";
/** Connected to the coach on LinkedIn (4 Dec): Connected, Replied, Interested or Booked. */
export type PoolConnectedFilter = "all" | "connected" | "not_connected";
/** Fit (job 278): a label, or "none" for people nobody has checked yet. */
export type PoolFitFilter = "all" | FitLabel | "none";
export type PoolDateAddedFilter =
  | "all"
  | "today"
  | "7d"
  | "30d"
  | "older_than_30d";
/** "all" | "none" | a specific tag name */
export type PoolTagFilter = string;
/** Empty means every headcount. "unknown" means no headcount on the row. */
export type PoolHeadcountFilter = string[];

export const POOL_HEADCOUNT_UNKNOWN = "unknown";

export const POOL_HEADCOUNT_FILTER_OPTIONS: Array<{
  key: string;
  label: string;
}> = [
  ...SALES_NAV_HEADCOUNT_BANDS.map((band) => ({
    key: band.label,
    label: band.label,
  })),
  { key: POOL_HEADCOUNT_UNKNOWN, label: "No headcount" },
];

export type PoolSortField =
  | "import_order"
  | "connected"
  | "name"
  | "title"
  | "company"
  | "fit"
  | "status"
  | "headcount"
  | "campaign"
  | "tags"
  | "industry"
  | "city"
  | "created_at"
  | "source";
export type PoolSortOrder = "asc" | "desc";

/** What people can be sorted by, in the Sort menu's order. Most are also column headings to click. */
export const POOL_SORT_OPTIONS: Array<{ key: PoolSortField; label: string }> = [
  { key: "import_order", label: "Sales Nav order" },
  { key: "fit", label: "Fit" },
  { key: "status", label: "Status" },
  { key: "headcount", label: "Headcount" },
  { key: "campaign", label: "Campaign" },
  { key: "created_at", label: "Date added" },
  { key: "connected", label: "Date connected" },
  { key: "name", label: "Name" },
  { key: "title", label: "Job title" },
  { key: "company", label: "Company" },
  { key: "industry", label: "Industry" },
  { key: "city", label: "City" },
  { key: "tags", label: "Tags" },
  { key: "source", label: "Source" },
];

/** Words for the two ways round, so nobody has to guess what "ascending" means for a status. */
export function poolSortOrderLabels(field: PoolSortField): { asc: string; desc: string } {
  switch (field) {
    case "import_order":
      return { asc: "Best match first", desc: "Best match last" };
    case "created_at":
    case "connected":
      return { asc: "Oldest first", desc: "Newest first" };
    case "campaign":
      return { asc: "In a campaign first", desc: "Not in a campaign first" };
    case "fit":
    case "status":
    case "headcount":
      return poolGroupOrderLabels(field);
    default:
      return { asc: "A → Z", desc: "Z → A" };
  }
}

/** The way round someone most likely wants when they pick it: newest dates and the furthest along first. */
export function poolSortStartOrder(field: PoolSortField): PoolSortOrder {
  return field === "created_at" || field === "connected" || field === "status" ? "desc" : "asc";
}

export type PoolGroupField =
  | "fit"
  | "connected"
  | "status"
  | "source"
  | "company"
  | "headcount"
  | "industry"
  | "city"
  | "campaign"
  | "tags"
  | "created_at";
export type PoolGroupOrder = "asc" | "desc" | "manual";

export type PersistedPoolGrouping = {
  /** First level. */
  field: PoolGroupField | null;
  /** Groups inside groups, e.g. Fit then Headcount. Up to two more levels. */
  thenBy?: PoolGroupField[];
  order: PoolGroupOrder;
  manualOrder: Record<string, string[]>;
};

/** 2 = Open Profile, 1 = Premium, 0 = unknown. Active people reply about twice as often. */
export function activityPriority(row: { open_profile?: boolean | null; linkedin_premium?: boolean | null }): number {
  if (row.open_profile) return 2;
  if (row.linkedin_premium) return 1;
  return 0;
}

export function defaultPoolGrouping(): PersistedPoolGrouping {
  return { field: null, thenBy: [], order: "asc", manualOrder: {} };
}

/** Words for the order toggle. Fit, Status and Headcount run in their own order, not A to Z. */
export function poolGroupOrderLabels(
  field: PoolGroupField | null
): { asc: string; desc: string } {
  switch (field) {
    case "fit":
      return { asc: "Good first", desc: "Bad first" };
    case "connected":
      return { asc: "Connected first", desc: "Not connected first" };
    case "status":
      return { asc: "Not contacted first", desc: "Booked first" };
    case "headcount":
      return { asc: "Smallest first", desc: "Largest first" };
    case "created_at":
      return { asc: "Newest first", desc: "Oldest first" };
    default:
      return { asc: "A → Z", desc: "Z → A" };
  }
}

/** Most levels of groups inside groups. */
export const POOL_GROUP_MAX_LEVELS = 3;

/** The fields to group by, top level first, no repeats. */
export function poolGroupFields(grouping: PersistedPoolGrouping): PoolGroupField[] {
  if (!grouping.field) return [];
  const fields: PoolGroupField[] = [grouping.field];
  for (const field of grouping.thenBy ?? []) {
    if (!fields.includes(field)) fields.push(field);
  }
  return fields.slice(0, POOL_GROUP_MAX_LEVELS);
}

export const POOL_GROUP_FIELDS: Array<{
  key: PoolGroupField;
  label: string;
}> = [
  { key: "fit", label: "Fit" },
  { key: "connected", label: "Connected" },
  { key: "status", label: "Status" },
  { key: "source", label: "Source" },
  { key: "company", label: "Company" },
  { key: "headcount", label: "Headcount" },
  { key: "industry", label: "Industry" },
  { key: "city", label: "City" },
  { key: "campaign", label: "Campaign" },
  { key: "tags", label: "Tags" },
  { key: "created_at", label: "Date added" },
];

export const POOL_CONTACT_FILTER_OPTIONS: Array<{
  key: PoolContactFilter;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "email", label: "Has email" },
  { key: "phone", label: "Has phone" },
  { key: "both", label: "Has email and phone" },
  { key: "none", label: "No email or phone" },
];

export const POOL_LINKEDIN_FILTER_OPTIONS: Array<{
  key: PoolLinkedInFilter;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "has", label: "Has LinkedIn" },
  { key: "none", label: "No LinkedIn" },
];

export const POOL_CONNECTED_FILTER_OPTIONS: Array<{
  key: PoolConnectedFilter;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "connected", label: "Connected" },
  { key: "not_connected", label: "Not connected" },
];

/** Statuses that mean they're connected to the coach: Connected, or further on. */
export const POOL_CONNECTED_STATUSES = ["connected", "replied", "interested", "booked"] as const;

export function poolRowIsConnected(row: Pick<PoolPerson, "outreach_status">): boolean {
  return (POOL_CONNECTED_STATUSES as readonly string[]).includes(row.outreach_status ?? "none");
}

export function poolRowMatchesConnectedFilter(
  row: Pick<PoolPerson, "outreach_status">,
  filter: PoolConnectedFilter
): boolean {
  if (filter === "all") return true;
  return poolRowIsConnected(row) === (filter === "connected");
}

export const POOL_DATE_ADDED_FILTER_OPTIONS: Array<{
  key: PoolDateAddedFilter;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "older_than_30d", label: "Older than 30 days" },
];

function startOfLocalDay(d = new Date()): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function poolRowMatchesFitFilter(
  row: Pick<PoolPerson, "fit">,
  filter: PoolFitFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "none") return !row.fit;
  return row.fit === filter;
}

export function poolRowMatchesStatusFilter(
  row: Pick<PoolPerson, "outreach_status">,
  filter: PoolStatusFilter
): boolean {
  if (filter === "all") return true;
  return (row.outreach_status ?? "none") === filter;
}

export function poolRowMatchesContactFilter(
  row: Pick<PoolPerson, "email" | "phone">,
  filter: PoolContactFilter
): boolean {
  if (filter === "all") return true;
  const hasEmail = Boolean(row.email?.trim());
  const hasPhone = Boolean(row.phone?.trim());
  if (filter === "email") return hasEmail;
  if (filter === "phone") return hasPhone;
  if (filter === "both") return hasEmail && hasPhone;
  return !hasEmail && !hasPhone;
}

export function poolRowMatchesLinkedInFilter(
  row: Pick<PoolPerson, "linkedin_url">,
  filter: PoolLinkedInFilter
): boolean {
  if (filter === "all") return true;
  const hasLinkedIn = Boolean(row.linkedin_url?.trim());
  if (filter === "has") return hasLinkedIn;
  return !hasLinkedIn;
}

export function poolRowMatchesDateAddedFilter(
  row: Pick<PoolPerson, "created_at">,
  filter: PoolDateAddedFilter,
  now = Date.now()
): boolean {
  if (filter === "all") return true;
  if (!row.created_at) return filter === "older_than_30d";
  const created = new Date(row.created_at).getTime();
  if (Number.isNaN(created)) return filter === "older_than_30d";
  const todayStart = startOfLocalDay(new Date(now));
  const ageMs = now - created;
  if (filter === "today") return created >= todayStart;
  if (filter === "7d") return ageMs <= 7 * 24 * 60 * 60 * 1000;
  if (filter === "30d") return ageMs <= 30 * 24 * 60 * 60 * 1000;
  return ageMs > 30 * 24 * 60 * 60 * 1000;
}

export function poolRowMatchesHeadcountFilter(
  row: Pick<PoolPerson, "team_size">,
  selected: PoolHeadcountFilter
): boolean {
  if (!selected.length) return true;
  const size = row.team_size?.trim() ?? "";
  if (!size) {
    return selected.some((value) => value.toLowerCase() === POOL_HEADCOUNT_UNKNOWN);
  }
  const folded = size.toLowerCase();
  return selected.some((value) => value.toLowerCase() === folded);
}

export function poolRowMatchesCityFilter(
  row: Pick<PoolPerson, "city" | "location" | "address">,
  query: string
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [row.city, row.location, row.address]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" ")
    .toLowerCase();
  return hay.includes(needle);
}

export function poolRowMatchesPostcodeFilter(
  row: Pick<PoolPerson, "postcode">,
  query: string
): boolean {
  const needle = query.trim();
  if (!needle) return true;
  if (!row.postcode) return false;
  return ukPostcodeMatches(row.postcode, needle);
}

export function poolRowMatchesIndustryFilter(
  row: Pick<PoolPerson, "industry">,
  query: string
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (row.industry ?? "").toLowerCase().includes(needle);
}

export function poolRowMatchesJobTitleFilter(
  row: Pick<PoolPerson, "job_title">,
  query: string
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  // Both as imported and as shown: "Managing Director" shows as "MD".
  return `${row.job_title ?? ""}\n${formatProspectJobTitle(row.job_title) ?? ""}`.toLowerCase().includes(needle);
}

export function poolRowMatchesTagFilter(
  row: Pick<PoolPerson, "tags">,
  filter: PoolTagFilter
): boolean {
  const tags = row.tags ?? [];
  if (filter === "all") return true;
  if (filter === "none") return tags.length === 0;
  const key = filter.trim().toLowerCase();
  if (!key) return true;
  return tags.some((tag) => tag.toLowerCase() === key);
}

/** False when the row carries any excluded tag (case-insensitive). */
export function poolRowPassesExcludedTags(
  row: Pick<PoolPerson, "tags">,
  excludeTags: string[]
): boolean {
  if (!excludeTags.length) return true;
  const excluded = new Set(excludeTags.map((tag) => tag.toLowerCase()));
  return !(row.tags ?? []).some((tag) => excluded.has(tag.toLowerCase()));
}

export type PoolGroupSection = {
  key: string;
  label: string;
  people: PoolPerson[];
  /** 0 = top level, 1 = a group inside a group, and so on. */
  depth?: number;
  /** People in the group above (or the whole list at the top), for the share shown in brackets. */
  parentTotal?: number;
  children?: PoolGroupSection[];
};

export function poolSourceLabel(source: string): string {
  return audienceItemSourceLabel(source);
}

export function poolAddressFromRaw(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const maps = (raw as { google_maps?: unknown }).google_maps;
  if (!maps || typeof maps !== "object") return null;
  const address = (maps as { address?: unknown }).address;
  if (typeof address !== "string") return null;
  const trimmed = address.trim();
  return trimmed || null;
}

export function poolIndustryFromSources(
  industry: string | null | undefined,
  raw: unknown
): string | null {
  const direct = industry?.trim();
  if (direct) return direct;
  if (!raw || typeof raw !== "object") return null;
  const maps = (raw as { google_maps?: unknown }).google_maps;
  if (!maps || typeof maps !== "object") return null;
  const category = (maps as { category?: unknown }).category;
  if (typeof category !== "string") return null;
  const trimmed = category.trim();
  return trimmed || null;
}

const UK_POSTCODE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;

export function formatUkPostcode(raw: string): string {
  const compact = raw.replace(/\s+/g, "").toUpperCase();
  if (compact.length <= 3) return compact;
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export function extractUkPostcode(text: string | null | undefined): string | null {
  const match = text?.match(UK_POSTCODE_RE);
  if (!match?.[1]) return null;
  return formatUkPostcode(match[1]);
}

/**
 * Outward-code match: "M1" hits M1 1AA and M1A, and misses M14.
 * "SW1" hits SW1A. A longer query matches the compact postcode prefix.
 */
export function ukPostcodeMatches(stored: string, query: string): boolean {
  const storedFull = stored.replace(/\s+/g, "").toUpperCase();
  const needle = query.replace(/\s+/g, "").toUpperCase();
  if (!needle || !storedFull) return false;
  const storedOut = storedFull.length > 3 ? storedFull.slice(0, -3) : storedFull;
  if (needle.length > storedOut.length) return storedFull.startsWith(needle);
  if (storedOut === needle) return true;
  if (!storedOut.startsWith(needle)) return false;
  return /^[A-Z]+$/.test(storedOut.slice(needle.length));
}

function cityBesidePostcode(address: string): string | null {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const index = parts.findIndex((part) => UK_POSTCODE_RE.test(part));
  if (index < 0) return null;
  const remainder = parts[index]!
    .replace(UK_POSTCODE_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  if (remainder && !/^\d+$/.test(remainder)) return remainder;
  for (let i = index - 1; i >= 0; i -= 1) {
    const prev = parts[i]!;
    if (/^\d/.test(prev)) continue;
    if (UK_POSTCODE_RE.test(prev)) continue;
    return prev;
  }
  return null;
}

function cityFromLocation(location: string | null | undefined): string | null {
  const first = location?.split(",")[0]?.trim() ?? "";
  if (!first) return null;
  const withoutPostcode = first
    .replace(UK_POSTCODE_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  return withoutPostcode || null;
}

export function poolPlaceFields(input: {
  address?: string | null;
  location?: string | null;
}): { city: string | null; postcode: string | null } {
  const address = input.address?.trim() || "";
  const location = input.location?.trim() || "";
  const postcode = extractUkPostcode(address) ?? extractUkPostcode(location);
  const city =
    (address ? cityBesidePostcode(address) : null) ?? cityFromLocation(location);
  return { city, postcode };
}

export function poolWebsiteHref(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

/** Whether a pool row can enroll in a campaign of the given primary channel. */
export function poolRowFitsCampaignChannel(
  row: Pick<
    PoolPerson,
    "linkedinCampaignable" | "emailCampaignable" | "whatsappCampaignable"
  >,
  channel: string | null | undefined
): boolean {
  if (channel === "email") return row.emailCampaignable;
  if (channel === "whatsapp") return row.whatsappCampaignable;
  return row.linkedinCampaignable;
}

export function poolRowIsBusiness(row: PoolPerson): boolean {
  if (row.place_id && !row.linkedin_url) return true;
  return businessNamesMatch(row.full_name, row.company);
}

export function poolDisplayName(row: PoolPerson): string {
  const raw = row.full_name?.trim() || "";
  if (!raw) return "";
  if (poolRowIsBusiness(row)) return formatBusinessLabel(raw) || raw;
  return formatProspectPersonName(raw) || raw;
}

export function poolLeadCompany(row: PoolPerson): string | null {
  const company = formatBusinessLabel(row.company);
  if (!company) return null;
  if (businessNamesMatch(company, poolDisplayName(row))) return null;
  if (businessNamesMatch(company, row.full_name)) return null;
  return company;
}

export function poolGroupIdentity(
  row: PoolPerson,
  field: PoolGroupField
): { key: string; label: string; rank: number } {
  switch (field) {
    case "fit": {
      // Same order campaigns use: Good, OK, not checked yet, Bad.
      const rank = fitRank(row.fit);
      if (!row.fit) return { key: "fit:none", label: "Not checked", rank };
      return { key: `fit:${row.fit}`, label: fitOption(row.fit).label, rank };
    }
    case "connected": {
      return poolRowIsConnected(row)
        ? { key: "connected:yes", label: "Connected", rank: 0 }
        : { key: "connected:no", label: "Not connected", rank: 1 };
    }
    case "status": {
      // Pipeline order: Not contacted first, Booked last.
      const status = row.outreach_status ?? "none";
      const rank = POOL_OUTREACH_STATUS_OPTIONS.findIndex((o) => o.key === status);
      return {
        key: `status:${status}`,
        label: POOL_OUTREACH_STATUS_OPTIONS[rank]?.label ?? "Not contacted",
        rank: Math.max(rank, 0),
      };
    }
    case "industry":
    case "city": {
      const value = (field === "industry" ? row.industry : row.city)?.trim() ?? "";
      if (!value) {
        return {
          key: `${field}:none`,
          label: field === "industry" ? "No industry" : "No city",
          rank: 1,
        };
      }
      return { key: `${field}:${value.toLowerCase()}`, label: value, rank: 0 };
    }
    case "source": {
      const label = poolSourceLabel(row.source);
      return {
        key: `source:${label.toLowerCase()}`,
        label,
        rank: 0,
      };
    }
    case "company": {
      const label = formatBusinessLabel(row.company) || "No company";
      return {
        key: `company:${label.toLowerCase()}`,
        label,
        rank: row.company?.trim() ? 0 : 1,
      };
    }
    case "headcount": {
      // Rank by band size so groups run small to large, not A to Z.
      const size = row.team_size?.trim() ?? "";
      if (!size) {
        return { key: "headcount:none", label: "No headcount", rank: 999 };
      }
      const index = SALES_NAV_HEADCOUNT_BANDS.findIndex(
        (band) => band.label.toLowerCase() === size.toLowerCase()
      );
      return {
        key: `headcount:${size.toLowerCase()}`,
        label: size,
        rank: index === -1 ? SALES_NAV_HEADCOUNT_BANDS.length : index,
      };
    }
    case "campaign": {
      return row.in_campaign
        ? { key: "campaign:yes", label: "In a campaign", rank: 0 }
        : { key: "campaign:no", label: "Not in a campaign", rank: 1 };
    }
    case "tags": {
      const tags = [...(row.tags ?? [])]
        .map((tag) => tag.trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
      if (!tags.length) {
        return { key: "tags:none", label: "No tags", rank: 1 };
      }
      const label = tags.join(", ");
      return {
        key: `tags:${label.toLowerCase()}`,
        label,
        rank: 0,
      };
    }
    case "created_at": {
      // One group a month, newest month first.
      const added = row.created_at ? new Date(row.created_at) : null;
      if (!added || Number.isNaN(added.getTime())) {
        return { key: "created_at:none", label: "No date", rank: 1 };
      }
      const month = added.getFullYear() * 12 + added.getMonth();
      return {
        key: `created_at:${month}`,
        label: added.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
        rank: -month,
      };
    }
  }
}

/** Campaigns by id, so people can be grouped under the campaign's name. */
export type PoolCampaignLookup = Map<string, { name: string; status: string }>;

/**
 * The groups a person sits in. One for most fields; by campaign it's one per
 * campaign they're in, so each group holds everyone in that campaign.
 */
function poolGroupIdentities(
  row: PoolPerson,
  field: PoolGroupField,
  campaigns?: PoolCampaignLookup
): Array<{ key: string; label: string; rank: number }> {
  if (field !== "campaign" || !campaigns) return [poolGroupIdentity(row, field)];
  if (!row.in_campaign) {
    return [{ key: "campaign:no", label: "Not in a campaign", rank: 3 }];
  }
  const known = [...new Set(row.campaign_ids ?? [])].flatMap((id) => {
    const campaign = campaigns.get(id);
    if (!campaign) return [];
    const archived = campaign.status === "archived";
    const name = campaign.name.trim() || "Untitled campaign";
    return [
      {
        key: `campaign:${id}`,
        label: archived ? `${name} (archived)` : name,
        rank: archived ? 1 : 0,
      },
    ];
  });
  return known.length
    ? known
    : [{ key: "campaign:other", label: "Other campaign", rank: 2 }];
}

export function groupPoolRows(
  rows: PoolPerson[],
  field: PoolGroupField,
  order: PoolGroupOrder,
  manualOrder: string[] = [],
  campaigns?: PoolCampaignLookup
): PoolGroupSection[] {
  const buckets = new Map<
    string,
    { label: string; rank: number; people: PoolPerson[] }
  >();
  for (const row of rows) {
    for (const ident of poolGroupIdentities(row, field, campaigns)) {
      const existing = buckets.get(ident.key);
      if (existing) existing.people.push(row);
      else {
        buckets.set(ident.key, {
          label: ident.label,
          rank: ident.rank,
          people: [row],
        });
      }
    }
  }
  const sections = [...buckets.entries()].map(([key, bucket]) => ({
    key,
    label: bucket.label,
    rank: bucket.rank,
    people: bucket.people,
  }));
  if (order === "manual") {
    const index = new Map(manualOrder.map((key, i) => [key, i]));
    sections.sort((a, b) => {
      const ai = index.has(a.key) ? (index.get(a.key) as number) : 999;
      const bi = index.has(b.key) ? (index.get(b.key) as number) : 999;
      return ai - bi || a.label.localeCompare(b.label);
    });
  } else {
    sections.sort((a, b) => {
      const rank = a.rank - b.rank;
      if (rank !== 0) return order === "desc" ? -rank : rank;
      const name = a.label.localeCompare(b.label, undefined, {
        sensitivity: "base",
      });
      return order === "desc" ? -name : name;
    });
  }
  return sections.map(({ key, label, people }) => ({ key, label, people }));
}

/** Groups inside groups: each level splits the one above it. Keys carry the parent's key. */
export function groupPoolRowsNested(
  rows: PoolPerson[],
  fields: PoolGroupField[],
  order: PoolGroupOrder,
  manualOrder: Record<string, string[]> = {},
  depth = 0,
  parentKey = "",
  campaigns?: PoolCampaignLookup
): PoolGroupSection[] {
  const [field, ...rest] = fields;
  if (!field) return [];
  return groupPoolRows(rows, field, order, manualOrder[field] ?? [], campaigns).map((section) => {
    const key = parentKey ? `${parentKey}/${section.key}` : section.key;
    return {
      ...section,
      key,
      depth,
      parentTotal: rows.length,
      children: rest.length
        ? groupPoolRowsNested(section.people, rest, order, manualOrder, depth + 1, key, campaigns)
        : undefined,
    };
  });
}

export type PoolGroupedItem =
  | { type: "header"; section: PoolGroupSection }
  | { type: "row"; section: PoolGroupSection; row: PoolPerson };

/** Flatten nested groups into table rows. A closed group hides everything inside it. */
export function flattenPoolGroups(
  sections: PoolGroupSection[],
  collapsedKeys: Set<string>
): PoolGroupedItem[] {
  const items: PoolGroupedItem[] = [];
  for (const section of sections) {
    items.push({ type: "header", section });
    if (collapsedKeys.has(section.key)) continue;
    if (section.children?.length) {
      items.push(...flattenPoolGroups(section.children, collapsedKeys));
    } else {
      for (const row of section.people) items.push({ type: "row", section, row });
    }
  }
  return items;
}

function poolTime(value: string | null | undefined): number {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** The two orders with rules of their own. Every other field goes through poolSortKey. */
export function comparePoolPeople(
  a: PoolPerson,
  b: PoolPerson,
  field: "import_order" | "connected",
  order: PoolSortOrder
): number {
  const dir = order === "asc" ? 1 : -1;
  if (field === "connected") {
    // Ideal Client first whichever way round (3 Dec): the best people to pick VIPs from, then by connection date.
    const ideal = (p: PoolPerson) => (p.tags ?? []).some((t) => t.toLowerCase() === IDEAL_CLIENT_TAG.toLowerCase());
    if (ideal(a) !== ideal(b)) return ideal(a) ? -1 : 1;
    return (poolTime(a.connected_at) - poolTime(b.connected_at)) * dir;
  }
  // Newest import first, then Sales Nav's own order within it.
  // People without a rank sit at the end of their import.
  let result =
    poolTime(b.source_ranked_at ?? b.created_at) -
    poolTime(a.source_ranked_at ?? a.created_at);
  // Within an import, Good fit before OK, then people not checked yet, Bad last (job 278).
  if (result === 0) result = fitRank(a.fit) - fitRank(b.fit);
  // Then active LinkedIn users first (Open Profile, then Premium).
  if (result === 0) result = activityPriority(b) - activityPriority(a);
  if (result === 0) {
    const aRank = a.source_rank ?? Number.MAX_SAFE_INTEGER;
    const bRank = b.source_rank ?? Number.MAX_SAFE_INTEGER;
    result = aRank - bRank;
  }
  return result * dir;
}

type PoolSortKey = {
  /** Nothing to sort by: last, whichever way round. */
  blank: boolean;
  rank: number;
  text: string;
  /** Newest first between people who are level, e.g. the latest reply. */
  recent: number;
};

function poolSortKey(
  row: PoolPerson,
  field: Exclude<PoolSortField, "import_order" | "connected">,
  campaigns?: PoolCampaignLookup
): PoolSortKey {
  const words = (value: string | null | undefined): PoolSortKey => {
    const text = value?.trim() ?? "";
    return { blank: !text, rank: 0, text, recent: 0 };
  };
  const ranked = (rank: number, blank = false): PoolSortKey => ({ blank, rank, text: "", recent: 0 });
  switch (field) {
    case "name":
      return words(row.full_name);
    case "title":
      return words(formatProspectJobTitle(row.job_title));
    case "company":
      return words(row.company);
    case "industry":
      return words(row.industry);
    case "city":
      return words(row.city);
    case "source":
      return words(poolSourceLabel(row.source));
    case "tags":
      return words(row.tags?.length ? poolGroupIdentity(row, "tags").label : null);
    case "fit":
      return ranked(fitRank(row.fit));
    case "headcount":
      return ranked(poolGroupIdentity(row, "headcount").rank, !row.team_size?.trim());
    case "created_at": {
      const added = poolTime(row.created_at);
      return ranked(added, !added);
    }
    case "status":
      return { ...ranked(poolGroupIdentity(row, "status").rank), recent: poolTime(row.outreach_status_at) };
    case "campaign": {
      // The campaign the column names first: a live one before an archived one.
      const [first] = poolGroupIdentities(row, "campaign", campaigns).sort((a, b) => a.rank - b.rank);
      return { ...ranked(first?.rank ?? 0), text: first?.label ?? "" };
    }
  }
}

const poolCollator = new Intl.Collator(undefined, { sensitivity: "base" });

/** People in the order picked. Level people keep Sales Nav order, so the best matches lead each run. */
export function sortPoolPeople(
  rows: PoolPerson[],
  field: PoolSortField,
  order: PoolSortOrder,
  campaigns?: PoolCampaignLookup
): PoolPerson[] {
  if (field === "import_order" || field === "connected") {
    return rows.slice().sort((a, b) => comparePoolPeople(a, b, field, order));
  }
  const dir = order === "asc" ? 1 : -1;
  return rows
    .map((row) => ({ row, key: poolSortKey(row, field, campaigns) }))
    .sort((a, b) => {
      if (a.key.blank !== b.key.blank) return a.key.blank ? 1 : -1;
      return (
        (a.key.rank - b.key.rank) * dir ||
        poolCollator.compare(a.key.text, b.key.text) * dir ||
        b.key.recent - a.key.recent ||
        comparePoolPeople(a.row, b.row, "import_order", "asc")
      );
    })
    .map(({ row }) => row);
}
