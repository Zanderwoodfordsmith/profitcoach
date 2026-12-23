import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";
import { normalizeLinkedInProfileUrl } from "@/lib/unipile/linkedinUrl";
import { normalizePoolEmail } from "@/lib/pool/identity";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isLeadListUuid } from "@/lib/leadLists/leadListId";
import {
  type AudienceListKind,
  type AudienceListSummary,
  displayListPersonName,
  MAX_POOL_ITEMS_PER_REQUEST,
  splitPersonName,
} from "@/lib/leadLists/audienceListShared";
export {
  AUDIENCE_LIST_KINDS,
  audienceItemSourceLabel,
  type AudienceListKind,
  type AudienceListSummary,
  displayListPersonName,
  MAX_POOL_ITEMS_PER_REQUEST,
  splitPersonName,
} from "@/lib/leadLists/audienceListShared";
export { isLeadListUuid, LEAD_LIST_UUID_RE } from "@/lib/leadLists/leadListId";

export const MAX_LIST_ITEMS_PER_REQUEST = 250;
export const MAX_POOL_ITEMS_TOTAL = 25_000;
/** Named lists used to be the inventory, so they were capped at 1,000.
 * Pool is the inventory now; a named list is a bag of the same size. */
export const MAX_LIST_ITEMS_TOTAL = MAX_POOL_ITEMS_TOTAL;

export const AUDIENCE_ITEM_SOURCES = [
  "lead_finder",
  "connections",
  "sales_nav_csv",
  "sales_nav",
  "manual",
  "search",
  "google_maps",
  "google_search",
  "a_leads",
] as const;
export type AudienceItemSource = (typeof AUDIENCE_ITEM_SOURCES)[number];

export type AudienceListPerson = {
  linkedin_url: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  linkedin_provider_id: string | null;
  email?: string | null;
  phone?: string | null;
  team_size?: string | null;
  industry?: string | null;
  revenue_range?: string | null;
  location?: string | null;
  open_profile?: boolean | null;
  linkedin_premium?: boolean | null;
  source: AudienceItemSource;
};

export type AudienceListItemRow = {
  id: string;
  list_id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  company: string | null;
  linkedin_url: string | null;
  source: string;
  created_at: string | null;
  in_campaign?: boolean;
};

export function normalizeAudienceKind(
  value: string | null | undefined
): AudienceListKind {
  if (value === "blacklist") return "blacklist";
  if (value === "pool") return "pool";
  return "audience";
}

export function listItemCapForKind(kind: AudienceListKind): number {
  return kind === "pool" ? MAX_POOL_ITEMS_TOTAL : MAX_LIST_ITEMS_TOTAL;
}

export function isAudienceItemSource(value: string): value is AudienceItemSource {
  return (AUDIENCE_ITEM_SOURCES as readonly string[]).includes(value);
}

export function parsePastedAudienceLines(text: string): AudienceListPerson[] {
  const lines = text
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const people: AudienceListPerson[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const parts = line.split(/,|\t/).map((part) => part.trim());
    const url = normalizeLinkedInProfileUrl(parts[0] || line);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    people.push({
      linkedin_url: url,
      first_name: parts[1] || null,
      last_name: parts[2] || null,
      company: parts[3] || null,
      title: parts[4] || null,
      linkedin_provider_id: null,
      source: "manual",
    });
  }
  return people;
}

export function mapAudiencePeopleInput(
  raw: unknown,
  source: AudienceItemSource,
  max = MAX_POOL_ITEMS_PER_REQUEST
): AudienceListPerson[] {
  if (!Array.isArray(raw)) return [];
  const people: AudienceListPerson[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const first =
      typeof row.first_name === "string" ? row.first_name.trim() || null : null;
    const last =
      typeof row.last_name === "string" ? row.last_name.trim() || null : null;
    const full =
      typeof row.full_name === "string" ? row.full_name.trim() : "";
    const split = !first && !last ? splitPersonName(full) : null;
    people.push({
      linkedin_url: url,
      first_name: first ?? split?.first_name ?? null,
      last_name: last ?? split?.last_name ?? null,
      company:
        typeof row.company === "string" ? row.company.trim() || null : null,
      title:
        typeof row.title === "string"
          ? row.title.trim() || null
          : typeof row.job_title === "string"
            ? row.job_title.trim() || null
            : null,
      linkedin_provider_id:
        typeof row.linkedin_provider_id === "string"
          ? row.linkedin_provider_id.trim() || null
          : null,
      source: isAudienceItemSource(String(row.source ?? ""))
        ? (row.source as AudienceItemSource)
        : source,
      email:
        typeof row.email === "string" ? row.email.trim() || null : null,
      phone:
        typeof row.phone === "string" ? row.phone.trim() || null : null,
      team_size:
        typeof row.team_size === "string" ? row.team_size.trim() || null : null,
      industry:
        typeof row.industry === "string" ? row.industry.trim() || null : null,
      revenue_range:
        typeof row.revenue_range === "string"
          ? row.revenue_range.trim() || null
          : null,
      location:
        typeof row.location === "string" ? row.location.trim() || null : null,
      open_profile:
        row.open_profile === true
          ? true
          : row.open_profile === false
            ? false
            : null,
      linkedin_premium:
        row.linkedin_premium === true
          ? true
          : row.linkedin_premium === false
            ? false
            : null,
    });
  }
  return people.slice(0, max);
}

export function sortAudienceLists(
  lists: AudienceListSummary[]
): AudienceListSummary[] {
  const rank = (kind: AudienceListKind) =>
    kind === "blacklist" ? 0 : kind === "pool" ? 1 : 2;
  return [...lists].sort((a, b) => {
    const kindDelta = rank(a.kind) - rank(b.kind);
    if (kindDelta !== 0) return kindDelta;
    const at = a.updated_at ? new Date(a.updated_at).getTime() : 0;
    const bt = b.updated_at ? new Date(b.updated_at).getTime() : 0;
    return bt - at;
  });
}

export function mapLeadListToSummary(row: {
  id: string;
  name?: string | null;
  kind?: string | null;
  source?: string | null;
  item_count?: number | null;
  updated_at?: string | null;
  created_at?: string | null;
  filters?: unknown;
}): AudienceListSummary {
  const filters =
    row.filters && typeof row.filters === "object" && !Array.isArray(row.filters)
      ? (row.filters as Record<string, unknown>)
      : null;
  return {
    id: row.id,
    name: (row.name ?? "").trim() || "Untitled list",
    kind: normalizeAudienceKind(row.kind),
    source: row.source ?? "manual",
    item_count: Number(row.item_count ?? 0),
    updated_at: row.updated_at ?? null,
    created_at: row.created_at ?? null,
    from_pool_import: filters?.from_pool_import === true,
    bca_new: filters?.bca_new === true,
    tab_order: typeof filters?.tab_order === "number" ? filters.tab_order : null,
  };
}

/** Short day stamp for import tabs, e.g. "14 Sep". */
export function poolImportListDateStamp(now = new Date()): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ] as const;
  return `${now.getDate()} ${months[now.getMonth()]}`;
}

/** Default name for a pool bulk-import list tab. */
export function defaultPoolImportListName(
  kind: "sales_nav" | "google_maps" | "google_search",
  now = new Date()
): string {
  const stamp = poolImportListDateStamp(now);
  if (kind === "google_maps") return `Maps · ${stamp}`;
  if (kind === "google_search") return `Search · ${stamp}`;
  return `Sales Nav · ${stamp}`;
}

const MAX_AUDIENCE_LIST_NAME_LENGTH = 120;

const LEAD_LIST_ITEM_COPY_FIELDS = [
  "source",
  "leadrocks_id",
  "full_name",
  "first_name",
  "last_name",
  "job_title",
  "company",
  "linkedin_url",
  "email",
  "phone",
  "team_size",
  "revenue_range",
  "industry",
  "location",
  "open_profile",
  "linkedin_premium",
  "match_reason",
  "raw",
  "place_id",
  "website",
  "identity_key",
  "tags",
  "contact_id",
  "fit",
  "fit_why",
  "fit_by",
  "fit_at",
] as const;

/** Unique copy name for duplicated audience / import list tabs. */
export function uniqueAudienceListCopyName(
  sourceName: string,
  existingNames: string[]
): string {
  const used = new Set(
    existingNames.map((name) => name.trim().toLowerCase()).filter(Boolean)
  );
  const label = sourceName.trim() || "List";
  const base = `${label} copy`.slice(0, MAX_AUDIENCE_LIST_NAME_LENGTH);
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; n < 100; n += 1) {
    const suffix = ` ${n}`;
    const candidate = `${base.slice(0, MAX_AUDIENCE_LIST_NAME_LENGTH - suffix.length)}${suffix}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${Date.now()}`.slice(0, MAX_AUDIENCE_LIST_NAME_LENGTH);
}

export async function ensureCoachBlacklist(
  coachId: string
): Promise<AudienceListSummary> {
  const { data: existing } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("*")
    .eq("coach_id", coachId)
    .eq("kind", "blacklist")
    .maybeSingle();
  if (existing) return mapLeadListToSummary(existing);

  const { data: created, error } = await supabaseAdmin
    .from("coach_lead_lists")
    .insert({
      coach_id: coachId,
      name: "Blacklist",
      source: "manual",
      kind: "blacklist",
      filters: { system: true },
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const { data: raced } = await supabaseAdmin
        .from("coach_lead_lists")
        .select("*")
        .eq("coach_id", coachId)
        .eq("kind", "blacklist")
        .maybeSingle();
      if (raced) return mapLeadListToSummary(raced);
    }
    throw new Error(error.message);
  }
  return mapLeadListToSummary(created);
}

export async function loadBlacklistedLinkedInUrls(
  coachId: string
): Promise<Set<string>> {
  const { data: list } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id")
    .eq("coach_id", coachId)
    .eq("kind", "blacklist")
    .maybeSingle();
  if (!list?.id) return new Set();

  const items = await loadAllListItemRows<{ linkedin_url: string | null }>(
    coachId,
    list.id,
    "linkedin_url"
  );

  const urls = new Set<string>();
  for (const item of items) {
    const url = normalizeLinkedInProfileUrl(String(item.linkedin_url ?? ""));
    if (url) urls.add(url);
  }
  return urls;
}

export async function loadBlacklistedEmails(
  coachId: string
): Promise<Set<string>> {
  const { data: list } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id")
    .eq("coach_id", coachId)
    .eq("kind", "blacklist")
    .maybeSingle();
  if (!list?.id) return new Set();

  const items = await loadAllListItemRows<{ email: string | null }>(
    coachId,
    list.id,
    "email"
  );

  const emails = new Set<string>();
  for (const item of items) {
    const email = normalizePoolEmail(
      typeof item.email === "string" ? item.email : null
    );
    if (email) emails.add(email);
  }
  return emails;
}

/**
 * Name + company key for spotting the same person when the LinkedIn links
 * differ (a coded /in/ACwAA… link on the campaign, a readable one on the
 * import, or a changed link). Null when first name, last name or company is
 * missing, so thin rows never match.
 */
export function campaignPersonKey(input: {
  first_name?: unknown;
  last_name?: unknown;
  full_name?: unknown;
  company?: unknown;
}): string | null {
  const text = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
  let first = text(input.first_name);
  let last = text(input.last_name);
  if (!first && !last) {
    const parts = text(input.full_name).split(/\s+/).filter(Boolean);
    first = parts[0] ?? "";
    last = parts.slice(1).join(" ");
  }
  const company = text(input.company)
    .replace(/\b(ltd|limited|the|inc|llp|plc|group|uk)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 6);
  if (first.length < 2 || last.length < 2 || company.length < 3) return null;
  return `${first}|${last}|${company}`;
}

/** LinkedIn links and name + company keys of everyone in any campaign for this coach. */
export async function loadEnrolledPeople(
  coachId: string
): Promise<{ urls: Set<string>; people: Set<string> }> {
  const page = await fetchAllSupabasePages<{
    linkedin_url: string | null;
    first_name: string | null;
    last_name: string | null;
    company: string | null;
  }>(async (from, to) =>
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("linkedin_url, first_name, last_name, company")
      .eq("coach_id", coachId)
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (page.error) throw new Error(page.error.message || "Unable to load campaigns.");

  const urls = new Set<string>();
  const people = new Set<string>();
  for (const row of page.data) {
    const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
    if (url) urls.add(url);
    const key = campaignPersonKey(row);
    if (key) people.add(key);
  }
  return { urls, people };
}

/** Emails already on any campaign lead for this coach (contact email or metadata). */
export async function loadEnrolledEmails(
  coachId: string
): Promise<Set<string>> {
  const { data: leads } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("contact_id, metadata")
    .eq("coach_id", coachId);

  const emails = new Set<string>();
  const contactIds: string[] = [];
  for (const row of leads ?? []) {
    const meta =
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {};
    const fromMeta = normalizePoolEmail(
      typeof meta.email === "string" ? meta.email : null
    );
    if (fromMeta) emails.add(fromMeta);
    if (typeof row.contact_id === "string" && row.contact_id) {
      contactIds.push(row.contact_id);
    }
  }

  const uniqueContactIds = [...new Set(contactIds)].slice(0, 2000);
  if (uniqueContactIds.length) {
    const { data: contacts } = await supabaseAdmin
      .from("contacts")
      .select("email")
      .eq("coach_id", coachId)
      .in("id", uniqueContactIds);
    for (const contact of contacts ?? []) {
      const email = normalizePoolEmail(
        typeof contact.email === "string" ? contact.email : null
      );
      if (email) emails.add(email);
    }
  }
  return emails;
}

export async function recountLeadListItems(listId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("list_id", listId);
  if (error) throw new Error(error.message);
  const itemCount = count ?? 0;
  await supabaseAdmin
    .from("coach_lead_lists")
    .update({
      item_count: itemCount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", listId);
  return itemCount;
}

export async function loadOwnedLeadList(
  coachId: string,
  listId: string
): Promise<{
  id: string;
  name: string | null;
  kind: AudienceListKind;
  source: string;
  item_count: number | null;
} | null> {
  const { data } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id, name, kind, source, item_count")
    .eq("id", listId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    kind: normalizeAudienceKind(data.kind),
    source: data.source ?? "manual",
    item_count: data.item_count,
  };
}

function toChunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Named-list membership: people already in the pool still belong on the new
 * list. Copy the pool row (same contact) instead of skipping them.
 * Skip only when they are already on this list, blacklisted, or over cap.
 */
export function planNamedListMembership<T extends { linkedin_url: string }>(opts: {
  people: T[];
  urlsOnTarget: Set<string>;
  urlsInPool: Set<string>;
  blacklistedUrls: Set<string>;
  room: number;
}): {
  copyUrls: string[];
  insertPeople: T[];
  skipped: number;
  blacklisted: number;
} {
  const seen = new Set(opts.urlsOnTarget);
  const copyUrls: string[] = [];
  const insertPeople: T[] = [];
  let skipped = 0;
  let blacklisted = 0;
  for (const person of opts.people) {
    const url = person.linkedin_url;
    if (seen.has(url)) {
      skipped += 1;
      continue;
    }
    if (opts.blacklistedUrls.has(url)) {
      blacklisted += 1;
      continue;
    }
    if (copyUrls.length + insertPeople.length >= opts.room) {
      skipped += 1;
      continue;
    }
    seen.add(url);
    if (opts.urlsInPool.has(url)) copyUrls.push(url);
    else insertPeople.push(person);
  }
  return { copyUrls, insertPeople, skipped, blacklisted };
}

async function insertLeadListItemRows(
  rows: Record<string, unknown>[]
): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;
  for (const chunk of toChunks(rows, 100)) {
    const { error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .insert(chunk);
    if (!error) {
      inserted += chunk.length;
      continue;
    }
    if (error.code !== "23505") throw new Error(error.message);
    for (const row of chunk) {
      const { error: oneError } = await supabaseAdmin
        .from("coach_lead_list_items")
        .insert(row);
      if (!oneError) {
        inserted += 1;
        continue;
      }
      if (oneError.code === "23505") skipped += 1;
      else throw new Error(oneError.message);
    }
  }
  return { inserted, skipped };
}

async function loadAllListItemRows<T>(
  coachId: string,
  listId: string,
  columns: string
): Promise<T[]> {
  const page = await fetchAllSupabasePages<T>(
    async (from, to) => {
      const result = await supabaseAdmin
        .from("coach_lead_list_items")
        .select(columns)
        .eq("coach_id", coachId)
        .eq("list_id", listId)
        .range(from, to);
      return {
        data: (result.data ?? null) as T[] | null,
        error: result.error,
      };
    },
    1000,
    MAX_POOL_ITEMS_TOTAL
  );
  if (page.error) {
    throw new Error(page.error.message || "Unable to load list items.");
  }
  return page.data;
}

async function existingUrlsOnList(
  coachId: string,
  listId: string
): Promise<Set<string>> {
  const data = await loadAllListItemRows<{ linkedin_url: string | null }>(
    coachId,
    listId,
    "linkedin_url"
  );
  const urls = new Set<string>();
  for (const row of data) {
    const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
    if (url) urls.add(url);
  }
  return urls;
}

async function loadPoolLinkedInUrls(
  coachId: string,
  urls: string[]
): Promise<Set<string>> {
  if (!urls.length) return new Set();
  const pool = await ensureCoachPool(coachId);
  const found = new Set<string>();
  for (const chunk of toChunks(
    urls.map((url) => `li:${url}`),
    100
  )) {
    const { data, error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .select("linkedin_url")
      .eq("coach_id", coachId)
      .eq("list_id", pool.id)
      .in("identity_key", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
      if (url) found.add(url);
    }
  }
  return found;
}

/**
 * Put people who already live in the pool onto a named list by copying the
 * pool row (same identity / contact). Does not create a second pool record.
 */
export async function copyMatchingPoolItemsOntoList(opts: {
  coachId: string;
  targetListId: string;
  identityKeys: string[];
}): Promise<{ added: number; skipped: number }> {
  const keys = [...new Set(opts.identityKeys.map((key) => key.trim()).filter(Boolean))];
  if (!keys.length) return { added: 0, skipped: 0 };

  const pool = await ensureCoachPool(opts.coachId);
  if (pool.id === opts.targetListId) {
    return { added: 0, skipped: keys.length };
  }

  const itemIds: string[] = [];
  for (const chunk of toChunks(keys, 100)) {
    const { data, error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .select("id")
      .eq("coach_id", opts.coachId)
      .eq("list_id", pool.id)
      .in("identity_key", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      if (typeof row.id === "string" && isLeadListUuid(row.id)) {
        itemIds.push(row.id);
      }
    }
  }
  if (!itemIds.length) return { added: 0, skipped: keys.length };

  let added = 0;
  let skipped = Math.max(0, keys.length - itemIds.length);
  for (const chunk of toChunks(itemIds, MAX_LIST_ITEMS_PER_REQUEST)) {
    const result = await copyLeadListItems({
      coachId: opts.coachId,
      sourceListId: pool.id,
      targetListId: opts.targetListId,
      itemIds: chunk,
    });
    added += result.added;
    skipped += result.skipped;
  }
  return { added, skipped };
}

export async function insertPeopleOnList(opts: {
  coachId: string;
  listId: string;
  kind: AudienceListKind;
  people: AudienceListPerson[];
}): Promise<{ added: number; skipped: number; blacklisted: number }> {
  const cap = listItemCapForKind(opts.kind);
  const currentCount = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("list_id", opts.listId);
  const already = currentCount.count ?? 0;
  const room = Math.max(0, cap - already);
  if (room === 0) {
    return { added: 0, skipped: opts.people.length, blacklisted: 0 };
  }

  const existing = await existingUrlsOnList(opts.coachId, opts.listId);
  const blacklisted =
    opts.kind === "blacklist"
      ? new Set<string>()
      : await loadBlacklistedLinkedInUrls(opts.coachId);
  const urlsInPool =
    opts.kind === "audience"
      ? await loadPoolLinkedInUrls(
          opts.coachId,
          opts.people.map((person) => person.linkedin_url)
        )
      : new Set<string>();

  const plan = planNamedListMembership({
    people: opts.people,
    urlsOnTarget: existing,
    urlsInPool,
    blacklistedUrls: blacklisted,
    room,
  });

  let copied = 0;
  let copySkipped = 0;
  if (plan.copyUrls.length) {
    const copyResult = await copyMatchingPoolItemsOntoList({
      coachId: opts.coachId,
      targetListId: opts.listId,
      identityKeys: plan.copyUrls.map((url) => `li:${url}`),
    });
    copied = copyResult.added;
    copySkipped = copyResult.skipped;
  }

  const rows: Record<string, unknown>[] = plan.insertPeople.map((person) => ({
    list_id: opts.listId,
    coach_id: opts.coachId,
    source: person.source,
    leadrocks_id: null,
    full_name: displayListPersonName(person),
    first_name: person.first_name,
    last_name: person.last_name,
    job_title: person.title,
    company: person.company,
    linkedin_url: person.linkedin_url,
    email: person.email ?? null,
    phone: person.phone ?? null,
    team_size: person.team_size?.trim() || null,
    industry: person.industry?.trim() || null,
    revenue_range: person.revenue_range?.trim() || null,
    location: person.location?.trim() || null,
    open_profile: person.open_profile ?? null,
    linkedin_premium: person.linkedin_premium ?? null,
    identity_key: `li:${person.linkedin_url}`,
    match_reason:
      person.source === "search" ? "LinkedIn search" : "Added to pool",
    raw: person.linkedin_provider_id
      ? { linkedin_provider_id: person.linkedin_provider_id }
      : {},
  }));

  const inserted = await insertLeadListItemRows(rows);
  return {
    added: copied + inserted.inserted,
    skipped: plan.skipped + copySkipped + inserted.skipped,
    blacklisted: plan.blacklisted,
  };
}

export type CampaignPersonForPool = {
  linkedin_url: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  contact_id: string | null;
};

/**
 * Put campaign people into the coach's Pool so Lead Lists can find them.
 * Skips people already in the Pool, blacklisted people and anyone without
 * a LinkedIn link. Returns the identity keys now in the Pool (new or not).
 */
export async function addCampaignPeopleToPool(
  coachId: string,
  people: CampaignPersonForPool[],
  /** Where they came from (28 Nov: LinkedIn connections imported at launch). */
  from: { source: AudienceItemSource | "manual"; matchReason: string } = { source: "manual", matchReason: "From a campaign" }
): Promise<{ added: number; identityKeys: string[] }> {
  const byUrl = new Map<string, CampaignPersonForPool>();
  for (const person of people) {
    const url = normalizeLinkedInProfileUrl(String(person.linkedin_url ?? ""));
    if (url && !byUrl.has(url)) byUrl.set(url, person);
  }
  if (!byUrl.size) return { added: 0, identityKeys: [] };

  const pool = await ensureCoachPool(coachId);
  const blacklisted = await loadBlacklistedLinkedInUrls(coachId);
  const inPool = new Set<string>();
  for (const chunk of toChunks(
    [...byUrl.keys()].map((url) => `li:${url}`),
    100
  )) {
    const { data, error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .select("identity_key")
      .eq("coach_id", coachId)
      .eq("list_id", pool.id)
      .in("identity_key", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      if (typeof row.identity_key === "string") inPool.add(row.identity_key);
    }
  }

  const { count } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("list_id", pool.id);
  let room = Math.max(0, MAX_POOL_ITEMS_TOTAL - (count ?? 0));

  const rows: Record<string, unknown>[] = [];
  for (const [url, person] of byUrl) {
    const key = `li:${url}`;
    if (inPool.has(key) || blacklisted.has(url) || room <= 0) continue;
    room -= 1;
    rows.push({
      list_id: pool.id,
      coach_id: coachId,
      source: from.source,
      leadrocks_id: null,
      full_name: displayListPersonName(person),
      first_name: person.first_name,
      last_name: person.last_name,
      job_title: person.title,
      company: person.company,
      linkedin_url: url,
      contact_id: person.contact_id,
      identity_key: key,
      match_reason: from.matchReason,
      raw: {},
    });
  }

  const inserted = rows.length
    ? await insertLeadListItemRows(rows)
    : { inserted: 0, skipped: 0 };
  if (inserted.inserted) await recountLeadListItems(pool.id);
  const identityKeys = [...byUrl.keys()]
    .filter((url) => !blacklisted.has(url))
    .map((url) => `li:${url}`);
  return { added: inserted.inserted, identityKeys };
}

/**
 * Ensure the coach has a pool list.
 * Backfill from legacy audience lists only when the pool is first created,
 * or when `backfill: true` is passed — never on every Pool GET.
 */
export async function ensureCoachPool(
  coachId: string,
  opts?: { backfill?: boolean }
): Promise<AudienceListSummary> {
  const { data: existing } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id, name, kind, source, item_count, updated_at, created_at, filters")
    .eq("coach_id", coachId)
    .eq("kind", "pool")
    .maybeSingle();

  if (existing) {
    if (opts?.backfill) {
      await backfillPoolFromAudienceLists(coachId, existing.id as string);
      const itemCount = await recountLeadListItems(existing.id as string);
      return { ...mapLeadListToSummary(existing), item_count: itemCount };
    }
    return mapLeadListToSummary(existing);
  }

  const pool = await createCoachPool(coachId);
  await backfillPoolFromAudienceLists(coachId, pool.id);
  const itemCount = await recountLeadListItems(pool.id);
  return { ...pool, item_count: itemCount };
}

async function createCoachPool(coachId: string): Promise<AudienceListSummary> {
  const { data: created, error } = await supabaseAdmin
    .from("coach_lead_lists")
    .insert({
      coach_id: coachId,
      name: "Pool",
      source: "mixed",
      kind: "pool",
      filters: { system: true },
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const { data: raced } = await supabaseAdmin
        .from("coach_lead_lists")
        .select("*")
        .eq("coach_id", coachId)
        .eq("kind", "pool")
        .maybeSingle();
      if (raced) return mapLeadListToSummary(raced);
    }
    throw new Error(error.message);
  }
  return mapLeadListToSummary(created);
}

/** Empty named audience list for coaches (campaigns / import snapshots). */
export async function createCoachAudienceList(opts: {
  coachId: string;
  name: string;
  source?: string;
  filters?: Record<string, unknown>;
}): Promise<AudienceListSummary> {
  const name = opts.name.trim().slice(0, MAX_AUDIENCE_LIST_NAME_LENGTH);
  if (!name) throw new Error("Give this list a name.");
  const { data, error } = await supabaseAdmin
    .from("coach_lead_lists")
    .insert({
      coach_id: opts.coachId,
      name,
      source: opts.source ?? "manual",
      kind: "audience",
      filters: opts.filters ?? {},
      item_count: 0,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Could not create list.");
  }
  return mapLeadListToSummary(data);
}

/**
 * Copy people from one owned list onto another (pool → audience, or list → list).
 * Skips rows already present on the target by identity_key.
 */
export async function copyLeadListItems(opts: {
  coachId: string;
  sourceListId: string;
  targetListId: string;
  itemIds: string[];
}): Promise<{ added: number; skipped: number; itemCount: number }> {
  if (opts.sourceListId === opts.targetListId) {
    throw new Error("Pick a different list.");
  }
  const itemIds = [...new Set(opts.itemIds.filter(isLeadListUuid))].slice(
    0,
    MAX_LIST_ITEMS_TOTAL
  );
  if (!itemIds.length) throw new Error("Select people to add.");

  const [source, target] = await Promise.all([
    loadOwnedLeadList(opts.coachId, opts.sourceListId),
    loadOwnedLeadList(opts.coachId, opts.targetListId),
  ]);
  if (!source) throw new Error("Source list not found.");
  if (!target) throw new Error("List not found.");
  if (target.kind === "blacklist") {
    throw new Error("Use Blacklist to move people there.");
  }
  if (target.kind === "pool") {
    throw new Error("People already live in the pool. Add them to a named list.");
  }

  const cap = listItemCapForKind(target.kind);
  const { count: currentCount, error: countError } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("list_id", opts.targetListId);
  if (countError) throw new Error(countError.message);
  const room = Math.max(0, cap - (currentCount ?? 0));
  if (room === 0) {
    return { added: 0, skipped: itemIds.length, itemCount: currentCount ?? 0 };
  }

  const existingKeys = await loadAllListItemRows<{
    identity_key: string | null;
  }>(opts.coachId, opts.targetListId, "identity_key");
  const usedKeys = new Set(
    existingKeys
      .map((row) =>
        typeof row.identity_key === "string" ? row.identity_key : null
      )
      .filter((key): key is string => Boolean(key))
  );

  let skipped = 0;
  let added = 0;
  let roomLeft = room;
  for (const chunk of toChunks(itemIds, MAX_LIST_ITEMS_PER_REQUEST)) {
    if (roomLeft === 0) {
      skipped += chunk.length;
      continue;
    }
    const { data: itemsRaw, error: itemsError } = await supabaseAdmin
      .from("coach_lead_list_items")
      .select(LEAD_LIST_ITEM_COPY_FIELDS.join(", "))
      .eq("coach_id", opts.coachId)
      .eq("list_id", opts.sourceListId)
      .in("id", chunk);
    if (itemsError) throw new Error(itemsError.message);

    const items = (itemsRaw ?? []) as unknown as Array<Record<string, unknown>>;
    const rows: Record<string, unknown>[] = [];
    for (const item of items) {
      const identityKey =
        typeof item.identity_key === "string" && item.identity_key
          ? item.identity_key
          : null;
      if (identityKey && usedKeys.has(identityKey)) {
        skipped += 1;
        continue;
      }
      if (rows.length >= roomLeft) {
        skipped += 1;
        continue;
      }
      if (identityKey) usedKeys.add(identityKey);
      rows.push({
        ...item,
        list_id: opts.targetListId,
        coach_id: opts.coachId,
      });
    }
    skipped += Math.max(0, chunk.length - items.length);

    if (!rows.length) continue;
    const inserted = await insertLeadListItemRows(rows);
    added += inserted.inserted;
    skipped += inserted.skipped;
    roomLeft -= inserted.inserted;
  }

  const itemCount = await recountLeadListItems(opts.targetListId);
  return { added, skipped, itemCount };
}

/**
 * Remove people from a named list by matching identity_keys of selected
 * items on another list (usually the pool).
 */
export async function removeMatchingLeadListItems(opts: {
  coachId: string;
  sourceListId: string;
  targetListId: string;
  itemIds: string[];
}): Promise<{ removed: number; itemCount: number }> {
  if (opts.sourceListId === opts.targetListId) {
    throw new Error("Pick a different list.");
  }
  const itemIds = [...new Set(opts.itemIds.filter(isLeadListUuid))].slice(
    0,
    MAX_LIST_ITEMS_PER_REQUEST
  );
  if (!itemIds.length) throw new Error("Select people to remove.");

  const [source, target] = await Promise.all([
    loadOwnedLeadList(opts.coachId, opts.sourceListId),
    loadOwnedLeadList(opts.coachId, opts.targetListId),
  ]);
  if (!source) throw new Error("Source list not found.");
  if (!target) throw new Error("List not found.");
  if (target.kind !== "audience") {
    throw new Error(
      target.kind === "blacklist"
        ? "Use Blacklist actions for the blacklist."
        : "Pick a named list to remove from."
    );
  }

  const { data: items, error: itemsError } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("identity_key, linkedin_url, place_id, email")
    .eq("coach_id", opts.coachId)
    .eq("list_id", opts.sourceListId)
    .in("id", itemIds);
  if (itemsError) throw new Error(itemsError.message);

  const identityKeys = new Set<string>();
  for (const item of items ?? []) {
    if (typeof item.identity_key === "string" && item.identity_key) {
      identityKeys.add(item.identity_key);
      continue;
    }
    if (typeof item.linkedin_url === "string" && item.linkedin_url) {
      identityKeys.add(`li:${item.linkedin_url}`);
    } else if (typeof item.place_id === "string" && item.place_id) {
      identityKeys.add(`place:${item.place_id}`);
    } else if (typeof item.email === "string" && item.email) {
      identityKeys.add(`email:${item.email.toLowerCase()}`);
    }
  }
  if (!identityKeys.size) {
    return {
      removed: 0,
      itemCount: Number(target.item_count ?? 0),
    };
  }

  const keys = [...identityKeys];
  const { data: matches, error: matchError } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id")
    .eq("coach_id", opts.coachId)
    .eq("list_id", opts.targetListId)
    .in("identity_key", keys);
  if (matchError) throw new Error(matchError.message);

  const matchIds = (matches ?? [])
    .map((row) => row.id as string)
    .filter(isLeadListUuid);
  if (!matchIds.length) {
    return {
      removed: 0,
      itemCount: Number(target.item_count ?? 0),
    };
  }

  const { error: deleteError } = await supabaseAdmin
    .from("coach_lead_list_items")
    .delete()
    .eq("coach_id", opts.coachId)
    .eq("list_id", opts.targetListId)
    .in("id", matchIds);
  if (deleteError) throw new Error(deleteError.message);

  const itemCount = await recountLeadListItems(opts.targetListId);
  return { removed: matchIds.length, itemCount };
}

/**
 * Duplicate an audience list (including pool import tabs) with all people.
 * Pool and blacklist lists cannot be duplicated.
 */
export async function duplicateCoachAudienceList(opts: {
  coachId: string;
  listId: string;
}): Promise<AudienceListSummary> {
  const { data: source, error: sourceError } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id, name, kind, source, filters")
    .eq("id", opts.listId)
    .eq("coach_id", opts.coachId)
    .maybeSingle();
  if (sourceError) throw new Error(sourceError.message);
  if (!source) throw new Error("List not found.");

  const kind = normalizeAudienceKind(source.kind);
  if (kind !== "audience") {
    throw new Error(
      kind === "blacklist"
        ? "The blacklist cannot be duplicated."
        : "The pool cannot be duplicated."
    );
  }

  const { data: nameRows } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("name")
    .eq("coach_id", opts.coachId)
    .eq("kind", "audience");
  const copyName = uniqueAudienceListCopyName(
    String(source.name ?? ""),
    (nameRows ?? []).map((row) => String(row.name ?? ""))
  );

  const filters =
    source.filters &&
    typeof source.filters === "object" &&
    !Array.isArray(source.filters)
      ? (source.filters as Record<string, unknown>)
      : {};

  const created = await createCoachAudienceList({
    coachId: opts.coachId,
    name: copyName,
    source: source.source ?? "manual",
    filters,
  });

  const items = await loadAllListItemRows<{ id: string }>(
    opts.coachId,
    opts.listId,
    "id"
  );

  const itemIds = items.map((row) => row.id).filter(isLeadListUuid);
  for (const chunk of toChunks(itemIds, MAX_LIST_ITEMS_PER_REQUEST)) {
    if (!chunk.length) continue;
    await copyLeadListItems({
      coachId: opts.coachId,
      sourceListId: opts.listId,
      targetListId: created.id,
      itemIds: chunk,
    });
  }

  const itemCount = await recountLeadListItems(created.id);
  return { ...created, item_count: itemCount };
}

async function backfillPoolFromAudienceLists(
  coachId: string,
  poolId: string
): Promise<void> {
  const { data: audienceLists } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id")
    .eq("coach_id", coachId)
    .eq("kind", "audience");
  const listIds = (audienceLists ?? []).map((row) => row.id as string);
  if (!listIds.length) return;

  const { data: items } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select(
      "full_name, first_name, last_name, job_title, company, linkedin_url, email, phone, source, raw"
    )
    .eq("coach_id", coachId)
    .in("list_id", listIds);

  const people = mapAudiencePeopleInput(
    (items ?? []).map((row) => ({
      linkedin_url: row.linkedin_url,
      first_name: row.first_name,
      last_name: row.last_name,
      full_name: row.full_name,
      company: row.company,
      title: row.job_title,
      email: row.email,
      phone: row.phone,
      source: row.source,
      linkedin_provider_id:
        row.raw && typeof row.raw === "object"
          ? (row.raw as Record<string, unknown>).linkedin_provider_id
          : null,
    })),
    "manual",
    MAX_POOL_ITEMS_TOTAL
  );
  if (!people.length) return;
  await insertPeopleOnList({
    coachId,
    listId: poolId,
    kind: "pool",
    people,
  });
}
