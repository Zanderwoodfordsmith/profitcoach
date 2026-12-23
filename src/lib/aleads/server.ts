import "server-only";

import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { normalizeLinkedInProfileUrl } from "@/lib/unipile/linkedinUrl";
import {
  AleadsError,
  aleadsAdvancedSearch,
  aleadsFindEmail,
  aleadsFindPhone,
  aleadsCompanySearch,
  aleadsSimilarCompanies,
  type AleadsCompanyRow,
  type AleadsEmailResult,
  type AleadsPersonRow,
} from "@/lib/aleads/client";
import {
  ALEADS_CALLS_PER_DAY,
  ALEADS_CALLS_PER_HOUR,
  BCA_CREDIT_STOP,
  BCA_MONTHLY_CREDITS,
  COACH_MONTHLY_CREDITS,
  COACH_WEEKLY_CREDITS,
  EMAIL_CREDITS,
  PHONE_CREDITS,
  allowanceWindows,
  type FindLeadsUsage,
} from "@/lib/aleads/allowance";
import { toAdvancedFilters, toCompanyFilters, type FindLeadsFilters } from "@/lib/aleads/filters";
import type {
  EmailLookupResult,
  EmailStatus,
  FindLeadsCompanyResponse,
  FindLeadsSearchResponse,
  FoundCompany,
  FoundPerson,
} from "@/lib/aleads/types";

/** A found email is trusted for 90 days; "none found" is asked again after 30. */
const EMAIL_FRESH_DAYS = 90;
const NOT_FOUND_RETRY_DAYS = 30;
/** The same search within 3 days comes from our copy. */
const SEARCH_CACHE_HOURS = 72;
export const EMAIL_LOOKUP_BATCH = 25;
const LOOKUP_CONCURRENCY = 5;

type PersonRow = {
  document_id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  linkedin_url: string | null;
  location: string | null;
  company_name: string | null;
  company_domain: string | null;
  company_website: string | null;
  company_size: string | null;
  industry: string | null;
  phone_available: boolean | null;
  email: string | null;
  email_status: EmailStatus | null;
  email_checked_at: string | null;
  phone: string | null;
  phone_checked_at: string | null;
};

const PERSON_COLUMNS =
  "document_id, full_name, first_name, last_name, job_title, linkedin_url, location, company_name, company_domain, company_website, company_size, industry, phone_available, email, email_status, email_checked_at, phone, phone_checked_at";

type Totals = {
  coach_week: number;
  coach_month: number;
  bca_month: number;
  calls_last_hour: number;
  calls_last_day: number;
};

type UsageInsert = {
  coach_id: string;
  actor_user_id: string;
  kind: "search" | "email" | "phone";
  document_id?: string | null;
  found: boolean;
  coach_credits: number;
  aleads_credits: number;
  aleads_called: boolean;
};

// ---------------------------------------------------------------------------
// Allowance

async function loadTotals(coachId: string): Promise<Totals> {
  const { weekStart, monthStart } = allowanceWindows();
  const { data, error } = await supabaseAdmin.rpc("aleads_usage_totals", {
    p_coach_id: coachId,
    p_week_start: weekStart.toISOString(),
    p_month_start: monthStart.toISOString(),
  });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as Partial<Totals> | null;
  return {
    coach_week: Number(row?.coach_week ?? 0),
    coach_month: Number(row?.coach_month ?? 0),
    bca_month: Number(row?.bca_month ?? 0),
    calls_last_hour: Number(row?.calls_last_hour ?? 0),
    calls_last_day: Number(row?.calls_last_day ?? 0),
  };
}

function usageFromTotals(totals: Totals, includeBca: boolean): FindLeadsUsage {
  const { weekEnd, monthEnd } = allowanceWindows();
  const usage: FindLeadsUsage = {
    week: { used: totals.coach_week, limit: COACH_WEEKLY_CREDITS, resetsAt: weekEnd.toISOString() },
    month: { used: totals.coach_month, limit: COACH_MONTHLY_CREDITS, resetsAt: monthEnd.toISOString() },
    left: Math.max(
      0,
      Math.min(COACH_WEEKLY_CREDITS - totals.coach_week, COACH_MONTHLY_CREDITS - totals.coach_month)
    ),
  };
  if (includeBca) usage.bca = { used: totals.bca_month, limit: BCA_MONTHLY_CREDITS };
  return usage;
}

export async function loadFindLeadsUsage(coachId: string, includeBca: boolean) {
  return usageFromTotals(await loadTotals(coachId), includeBca);
}

/** Room to call A-Leads `calls` more times, or the reason we can't. */
function aleadsRoom(totals: Totals, calls: number): "ok" | "busy" | "bca_out" {
  if (totals.bca_month >= BCA_CREDIT_STOP) return "bca_out";
  if (
    totals.calls_last_hour + calls > ALEADS_CALLS_PER_HOUR ||
    totals.calls_last_day + calls > ALEADS_CALLS_PER_DAY
  ) {
    return "busy";
  }
  return "ok";
}

async function recordUsage(rows: UsageInsert[]) {
  if (!rows.length) return;
  const { error } = await supabaseAdmin.from("aleads_usage").insert(rows);
  if (error) console.error("[aleads] usage insert failed", error.message);
}

// ---------------------------------------------------------------------------
// People store

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text || null;
}

function industryOf(row: AleadsPersonRow): string | null {
  const raw = row.experimental_industries ?? row.industry;
  if (Array.isArray(raw)) return clean(raw[0]);
  return clean(raw);
}

function storeRowFromSearch(row: AleadsPersonRow, now: string) {
  const first = clean(row.member_name_first);
  const last = clean(row.member_name_last);
  return {
    document_id: String(row.document_id),
    member_id: typeof row.member_id === "number" ? row.member_id : null,
    full_name: clean(row.member_full_name) ?? ([first, last].filter(Boolean).join(" ") || null),
    first_name: first,
    last_name: last,
    job_title: clean(row.job_title),
    linkedin_url:
      normalizeLinkedInProfileUrl(row.member_linkedin_url ?? "") ??
      (row.member_linkedin_username
        ? normalizeLinkedInProfileUrl(`linkedin.com/in/${row.member_linkedin_username}`)
        : null),
    linkedin_username: clean(row.member_linkedin_username),
    location: clean(row.member_location_raw_address),
    country: clean(row.member_location_country),
    company_name: clean(row.company_name),
    company_domain: clean(row.domain),
    company_website: clean(row.website),
    company_linkedin_url: clean(row.company_linkedin_url),
    company_size:
      clean(row.size_range) ??
      (typeof row.company_headcount === "number" && row.company_headcount > 0
        ? `${row.company_headcount.toLocaleString("en-GB")} staff`
        : null),
    company_id: typeof row.company_id === "number" ? row.company_id : null,
    industry: industryOf(row),
    phone_available: typeof row.phone_number_available === "boolean" ? row.phone_number_available : null,
    // The logo comes as a big base64 string; we don't need it.
    raw: { ...row, company_logo: undefined },
    last_seen_at: now,
  };
}

async function loadPeople(ids: string[]): Promise<Map<string, PersonRow>> {
  const map = new Map<string, PersonRow>();
  if (!ids.length) return map;
  const { data, error } = await supabaseAdmin
    .from("aleads_people")
    .select(PERSON_COLUMNS)
    .in("document_id", ids);
  if (error) throw new Error(error.message);
  for (const row of (data ?? []) as PersonRow[]) map.set(row.document_id, row);
  return map;
}

/** What this coach has already asked for: id → kind → found. */
async function loadCoachLookups(coachId: string, ids: string[]) {
  const lookups = new Map<string, { email?: boolean; phone?: boolean }>();
  if (!ids.length) return lookups;
  const { data, error } = await supabaseAdmin
    .from("aleads_usage")
    .select("document_id, kind, found")
    .eq("coach_id", coachId)
    .in("kind", ["email", "phone"])
    .in("document_id", ids);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const id = row.document_id as string;
    const entry = lookups.get(id) ?? {};
    const kind = row.kind as "email" | "phone";
    entry[kind] = Boolean(entry[kind]) || row.found === true;
    lookups.set(id, entry);
  }
  return lookups;
}

async function loadInContacts(coachId: string, urls: string[]): Promise<Set<string>> {
  const set = new Set<string>();
  if (!urls.length) return set;
  const { data } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("linkedin_url")
    .eq("coach_id", coachId)
    .in("linkedin_url", urls);
  for (const row of data ?? []) {
    if (typeof row.linkedin_url === "string") set.add(row.linkedin_url);
  }
  return set;
}

function toFoundPerson(
  row: PersonRow,
  asked: { email?: boolean; phone?: boolean } | undefined,
  inContacts: boolean
): FoundPerson {
  const emailAsked = asked?.email !== undefined;
  const phoneAsked = asked?.phone !== undefined;
  return {
    id: row.document_id,
    name:
      row.full_name ?? ([row.first_name, row.last_name].filter(Boolean).join(" ") || "Unknown"),
    title: row.job_title,
    company: row.company_name,
    website: row.company_website ?? (row.company_domain ? `https://${row.company_domain}` : null),
    linkedinUrl: row.linkedin_url,
    location: row.location,
    teamSize: row.company_size,
    industry: row.industry,
    phoneAvailable: row.phone_available !== false,
    email: emailAsked && asked?.email ? row.email : null,
    emailStatus: emailAsked ? (asked?.email && row.email ? row.email_status : "not_found") : null,
    phone: phoneAsked && asked?.phone ? row.phone : null,
    phoneStatus: phoneAsked ? (asked?.phone && row.phone ? "found" : "not_found") : null,
    inContacts,
  };
}

async function decorate(coachId: string, ids: string[], people: Map<string, PersonRow>) {
  const urls = [...people.values()]
    .map((p) => p.linkedin_url)
    .filter((u): u is string => Boolean(u));
  const [lookups, inContacts] = await Promise.all([
    loadCoachLookups(coachId, ids),
    loadInContacts(coachId, urls),
  ]);
  return ids
    .map((id) => people.get(id))
    .filter((row): row is PersonRow => Boolean(row))
    .map((row) =>
      toFoundPerson(row, lookups.get(row.document_id), Boolean(row.linkedin_url && inContacts.has(row.linkedin_url)))
    );
}

// ---------------------------------------------------------------------------
// Search

export function filtersHash(filters: FindLeadsFilters): string {
  return createHash("sha256").update(JSON.stringify(filters)).digest("hex").slice(0, 32);
}

export async function searchFindLeads(opts: {
  coachId: string;
  actorId: string;
  filters: FindLeadsFilters;
  page: number;
}): Promise<FindLeadsSearchResponse> {
  const hash = filtersHash(opts.filters);
  const since = new Date(Date.now() - SEARCH_CACHE_HOURS * 3_600_000).toISOString();
  const { data: cached } = await supabaseAdmin
    .from("aleads_search_pages")
    .select("document_ids, total, viewable")
    .eq("filters_hash", hash)
    .eq("page", opts.page)
    .gte("fetched_at", since)
    .maybeSingle();

  let ids: string[];
  let total: number;
  let viewable: number;
  let people: Map<string, PersonRow>;

  if (cached) {
    ids = (cached.document_ids as string[]) ?? [];
    total = Number(cached.total) || 0;
    viewable = Number(cached.viewable) || 0;
    people = await loadPeople(ids);
  } else {
    const totals = await loadTotals(opts.coachId);
    const room = aleadsRoom(totals, 1);
    if (room === "bca_out") {
      throw new AleadsError("Find Leads is paused until next month. BCA has used this month's searches.", "out_of_credits");
    }
    if (room === "busy") throw new AleadsError("Find Leads is busy. Try again in a few minutes.", "busy");

    const result = await aleadsAdvancedSearch(toAdvancedFilters(opts.filters), opts.page);
    const now = new Date().toISOString();
    const rows = result.rows.filter((row) => row.document_id);
    ids = rows.map((row) => String(row.document_id));
    total = result.total;
    viewable = result.viewable;

    if (rows.length) {
      const { error } = await supabaseAdmin
        .from("aleads_people")
        .upsert(rows.map((row) => storeRowFromSearch(row, now)), { onConflict: "document_id" });
      if (error) throw new Error(error.message);
    }
    await Promise.all([
      supabaseAdmin.from("aleads_search_pages").upsert(
        { filters_hash: hash, page: opts.page, document_ids: ids, total, viewable, fetched_at: now },
        { onConflict: "filters_hash,page" }
      ),
      recordUsage([
        {
          coach_id: opts.coachId,
          actor_user_id: opts.actorId,
          kind: "search",
          found: rows.length > 0,
          coach_credits: 0,
          aleads_credits: rows.length > 0 ? 1 : 0,
          aleads_called: true,
        },
      ]),
    ]);
    people = await loadPeople(ids);
  }

  return {
    people: await decorate(opts.coachId, ids, people),
    total,
    viewable,
    page: opts.page,
    pageSize: Math.max(ids.length, 25),
  };
}

// ---------------------------------------------------------------------------
// Emails

function daysAgo(iso: string | null): number {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / 86_400_000;
}

/** A stored answer we can reuse without asking A-Leads again. */
function storedEmail(row: PersonRow | undefined): { email: string | null; status: EmailStatus } | null {
  if (!row?.email_checked_at || !row.email_status) return null;
  const age = daysAgo(row.email_checked_at);
  if (row.email && row.email_status !== "not_found" && age <= EMAIL_FRESH_DAYS) {
    return { email: row.email, status: row.email_status };
  }
  if (row.email_status === "not_found" && age <= NOT_FOUND_RETRY_DAYS) {
    return { email: null, status: "not_found" };
  }
  return null;
}

export function emailStatusFrom(result: AleadsEmailResult): EmailStatus {
  if (!result.email) return "not_found";
  if (result.catchAll) return "catch_all";
  const quality = (result.quality ?? "").toLowerCase();
  const verdict = (result.result ?? "").toLowerCase();
  if (quality === "good" || verdict === "ok" || verdict === "valid" || verdict === "deliverable") {
    return "verified";
  }
  return "unsure";
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

export async function findLeadsEmails(opts: {
  coachId: string;
  actorId: string;
  ids: string[];
}): Promise<{ results: EmailLookupResult[]; message: string | null }> {
  const ids = [...new Set(opts.ids)].slice(0, EMAIL_LOOKUP_BATCH);
  const [people, lookups, totals] = await Promise.all([
    loadPeople(ids),
    loadCoachLookups(opts.coachId, ids),
    loadTotals(opts.coachId),
  ]);

  let left = usageFromTotals(totals, false).left;
  const results = new Map<string, EmailLookupResult>();
  const usage: UsageInsert[] = [];
  const toAsk: string[] = [];
  let message: string | null = null;

  for (const id of ids) {
    const row = people.get(id);
    if (!row) continue;
    const asked = lookups.get(id)?.email;
    const stored = storedEmail(row);

    // Already theirs: show it again, free.
    if (asked === true && row.email) {
      results.set(id, { id, email: row.email, emailStatus: row.email_status });
      continue;
    }
    if (stored && stored.status === "not_found") {
      results.set(id, { id, email: null, emailStatus: "not_found" });
      if (asked === undefined) {
        usage.push({ coach_id: opts.coachId, actor_user_id: opts.actorId, kind: "email", document_id: id, found: false, coach_credits: 0, aleads_credits: 0, aleads_called: false });
      }
      continue;
    }
    if (left < EMAIL_CREDITS) {
      results.set(id, { id, email: null, emailStatus: null, skipped: "limit" });
      message = "You've used this week's or this month's credits.";
      continue;
    }
    if (stored?.email) {
      // Another coach found it already: no call to A-Leads.
      left -= EMAIL_CREDITS;
      results.set(id, { id, email: stored.email, emailStatus: stored.status });
      usage.push({ coach_id: opts.coachId, actor_user_id: opts.actorId, kind: "email", document_id: id, found: true, coach_credits: EMAIL_CREDITS, aleads_credits: 0, aleads_called: false });
      continue;
    }
    // Hold a credit for each person we ask A-Leads about.
    left -= EMAIL_CREDITS;
    toAsk.push(id);
  }

  if (toAsk.length) {
    const room = aleadsRoom(totals, toAsk.length);
    if (room !== "ok") {
      for (const id of toAsk) results.set(id, { id, email: null, emailStatus: null, skipped: "busy" });
      message =
        room === "bca_out"
          ? "Find Leads is paused until next month."
          : "Find Leads is busy. Try the rest in a few minutes.";
    } else {
      const state: { stopped: AleadsError | null } = { stopped: null };
      const now = new Date().toISOString();
      const found = await inBatches(toAsk, LOOKUP_CONCURRENCY, async (id) => {
        if (state.stopped) return { id, result: null as AleadsEmailResult | null };
        try {
          return { id, result: await aleadsFindEmail(id) };
        } catch (e) {
          if (e instanceof AleadsError && (e.kind === "busy" || e.kind === "out_of_credits" || e.kind === "no_key")) {
            state.stopped = e;
          }
          console.error("[aleads] find-email failed", id, e instanceof Error ? e.message : e);
          return { id, result: null };
        }
      });

      for (const { id, result } of found) {
        if (!result) {
          results.set(id, { id, email: null, emailStatus: null, skipped: "busy" });
          continue;
        }
        const status = emailStatusFrom(result);
        const hit = Boolean(result.email);
        await supabaseAdmin
          .from("aleads_people")
          .update({ email: result.email, email_status: status, email_checked_at: now })
          .eq("document_id", id);
        results.set(id, { id, email: result.email, emailStatus: status });
        usage.push({
          coach_id: opts.coachId,
          actor_user_id: opts.actorId,
          kind: "email",
          document_id: id,
          found: hit,
          coach_credits: hit ? EMAIL_CREDITS : 0,
          aleads_credits: hit ? EMAIL_CREDITS : 0,
          aleads_called: true,
        });
      }
      if (state.stopped) message = state.stopped.message;
    }
  }

  await recordUsage(usage);
  return {
    results: ids.map((id) => results.get(id)).filter((r): r is EmailLookupResult => Boolean(r)),
    message,
  };
}

// ---------------------------------------------------------------------------
// Phone (one person at a time, 15 credits when found)

export async function findLeadsPhone(opts: {
  coachId: string;
  actorId: string;
  id: string;
}): Promise<{ phone: string | null; status: "found" | "not_found" }> {
  const [people, lookups, totals] = await Promise.all([
    loadPeople([opts.id]),
    loadCoachLookups(opts.coachId, [opts.id]),
    loadTotals(opts.coachId),
  ]);
  const row = people.get(opts.id);
  if (!row) throw new AleadsError("Search again, then ask for the phone.", "bad_request");

  if (lookups.get(opts.id)?.phone === true && row.phone) return { phone: row.phone, status: "found" };

  const age = daysAgo(row.phone_checked_at);
  if (row.phone_checked_at && !row.phone && age <= NOT_FOUND_RETRY_DAYS) {
    return { phone: null, status: "not_found" };
  }
  if (usageFromTotals(totals, false).left < PHONE_CREDITS) {
    throw new AleadsError(`A phone uses ${PHONE_CREDITS} credits and you don't have enough left.`, "bad_request");
  }

  const base = { coach_id: opts.coachId, actor_user_id: opts.actorId, kind: "phone" as const, document_id: opts.id };
  if (row.phone && age <= EMAIL_FRESH_DAYS) {
    await recordUsage([{ ...base, found: true, coach_credits: PHONE_CREDITS, aleads_credits: 0, aleads_called: false }]);
    return { phone: row.phone, status: "found" };
  }

  const room = aleadsRoom(totals, 1);
  if (room === "bca_out") throw new AleadsError("Find Leads is paused until next month.", "out_of_credits");
  if (room === "busy") throw new AleadsError("Find Leads is busy. Try again in a few minutes.", "busy");

  const handle = row.linkedin_url ?? null;
  if (!handle) throw new AleadsError("This person has no LinkedIn profile to look up.", "bad_request");
  const phone = await aleadsFindPhone(handle);
  await supabaseAdmin
    .from("aleads_people")
    .update({ phone, phone_checked_at: new Date().toISOString() })
    .eq("document_id", opts.id);
  await recordUsage([
    {
      ...base,
      found: Boolean(phone),
      coach_credits: phone ? PHONE_CREDITS : 0,
      aleads_credits: phone ? PHONE_CREDITS : 0,
      aleads_called: true,
    },
  ]);
  return { phone, status: phone ? "found" : "not_found" };
}

// ---------------------------------------------------------------------------
// Add to Contacts

/** Pool records for these people, with the email and phone only if this coach got them. */
export async function poolRecordsForPeople(coachId: string, ids: string[]) {
  const [people, lookups] = await Promise.all([loadPeople(ids), loadCoachLookups(coachId, ids)]);
  return ids
    .map((id) => people.get(id))
    .filter((row): row is PersonRow => Boolean(row))
    .map((row) => {
      const asked = lookups.get(row.document_id);
      const email = asked?.email && row.email ? row.email : null;
      const phone = asked?.phone && row.phone ? row.phone : null;
      return {
        source: "a_leads" as const,
        full_name: row.full_name,
        first_name: row.first_name,
        last_name: row.last_name,
        job_title: row.job_title,
        company: row.company_name,
        team_size: row.company_size,
        industry: row.industry,
        linkedin_url: row.linkedin_url,
        email,
        phone,
        website: row.company_website ?? (row.company_domain ? `https://${row.company_domain}` : null),
        location: row.location,
        match_reason: "Find Leads",
        raw: {
          a_leads: {
            document_id: row.document_id,
            email_status: email ? row.email_status : null,
            email_checked_at: email ? row.email_checked_at : null,
          },
        },
      };
    });
}

// ---------------------------------------------------------------------------
// Companies

type CompanyRow = {
  company_id: number;
  name: string | null;
  domain: string | null;
  website: string | null;
  linkedin_url: string | null;
  industry: string | null;
  size_range: string | null;
  headcount: number | null;
  hq_address: string | null;
  keywords: string[] | null;
};

function storeRowFromCompany(row: AleadsCompanyRow, now: string) {
  return {
    company_id: Number(row.company_id),
    name: clean(row.company_name),
    domain: clean(row.domain),
    website: clean(row.website),
    linkedin_url: clean(row.company_linkedin_url),
    industry: clean(row.industry),
    size_range: clean(row.size_range),
    mapped_size: typeof row.mapped_company_size === "number" ? row.mapped_company_size : null,
    headcount:
      typeof row.employees_count === "number"
        ? row.employees_count
        : typeof row.company_headcount === "number"
          ? row.company_headcount
          : null,
    hq_address: clean(row.hq_full_address),
    keywords: Array.isArray(row.categories_and_keywords)
      ? row.categories_and_keywords.filter((k): k is string => typeof k === "string").slice(0, 40)
      : [],
    description: clean(row.description_metadata_raw),
    raw: { ...row, company_logo: undefined },
    last_seen_at: now,
  };
}

/** "Unit 4; Mill Lane; Dunstable, Bedfordshire LU5 5ZX, GB" -> "Dunstable". */
function townOf(address: string | null): string | null {
  if (!address) return null;
  const last = address.split(";").pop()?.trim() ?? "";
  const town = last.split(",")[0]?.trim();
  return town || address;
}

function toFoundCompany(row: CompanyRow): FoundCompany {
  return {
    id: String(row.company_id),
    name: row.name ?? row.domain ?? "Unknown",
    website: row.website ?? (row.domain ? `https://${row.domain}` : null),
    domain: row.domain,
    linkedinUrl: row.linkedin_url,
    industry: row.industry,
    teamSize: row.size_range ?? (row.headcount ? `${row.headcount.toLocaleString("en-GB")} staff` : null),
    headcount: row.headcount,
    hq: townOf(row.hq_address),
    keywords: row.keywords ?? [],
  };
}

async function loadCompanies(ids: string[]): Promise<FoundCompany[]> {
  if (!ids.length) return [];
  const { data, error } = await supabaseAdmin
    .from("aleads_companies")
    .select("company_id, name, domain, website, linkedin_url, industry, size_range, headcount, hq_address, keywords")
    .in("company_id", ids.map(Number));
  if (error) throw new Error(error.message);
  const byId = new Map((data ?? []).map((row) => [String(row.company_id), row as CompanyRow]));
  return ids
    .map((id) => byId.get(id))
    .filter((row): row is CompanyRow => Boolean(row))
    .map(toFoundCompany);
}

/** Company search or "more like this", cached like people searches. */
export async function searchFindLeadsCompanies(opts: {
  coachId: string;
  actorId: string;
  filters: FindLeadsFilters;
  page: number;
  similarTo?: string | null;
}): Promise<FindLeadsCompanyResponse> {
  const similarId = opts.similarTo && /^\d+$/.test(opts.similarTo) ? opts.similarTo : null;
  const hash = similarId
    ? `similar:${similarId}`
    : `companies:${filtersHash(opts.filters)}`;
  const since = new Date(Date.now() - SEARCH_CACHE_HOURS * 3_600_000).toISOString();
  const { data: cached } = await supabaseAdmin
    .from("aleads_search_pages")
    .select("document_ids, total, viewable")
    .eq("filters_hash", hash)
    .eq("page", opts.page)
    .gte("fetched_at", since)
    .maybeSingle();

  let ids: string[];
  let total: number;
  let viewable = 0;
  if (cached) {
    ids = (cached.document_ids as string[]) ?? [];
    total = Number(cached.total) || 0;
    viewable = Number(cached.viewable) || 0;
  } else {
    const totals = await loadTotals(opts.coachId);
    const room = aleadsRoom(totals, 1);
    if (room === "bca_out") {
      throw new AleadsError("Find Leads is paused until next month. BCA has used this month's searches.", "out_of_credits");
    }
    if (room === "busy") throw new AleadsError("Find Leads is busy. Try again in a few minutes.", "busy");

    let rows: AleadsCompanyRow[];
    if (similarId) {
      rows = await aleadsSimilarCompanies([Number(similarId)], opts.page);
      total = rows.length;
    } else {
      const result = await aleadsCompanySearch(toCompanyFilters(opts.filters), opts.page);
      rows = result.rows;
      total = result.total;
      viewable = result.viewable;
    }
    rows = rows.filter((row) => typeof row.company_id === "number");
    ids = rows.map((row) => String(row.company_id));
    const now = new Date().toISOString();
    if (rows.length) {
      const { error } = await supabaseAdmin
        .from("aleads_companies")
        .upsert(rows.map((row) => storeRowFromCompany(row, now)), { onConflict: "company_id" });
      if (error) throw new Error(error.message);
    }
    await Promise.all([
      supabaseAdmin.from("aleads_search_pages").upsert(
        { filters_hash: hash, page: opts.page, document_ids: ids, total, viewable, fetched_at: now },
        { onConflict: "filters_hash,page" }
      ),
      recordUsage([
        {
          coach_id: opts.coachId,
          actor_user_id: opts.actorId,
          kind: "search",
          found: rows.length > 0,
          coach_credits: 0,
          aleads_credits: rows.length > 0 ? 1 : 0,
          aleads_called: true,
        },
      ]),
    ]);
  }

  const companies = await loadCompanies(ids);
  return {
    companies,
    total,
    viewable,
    page: opts.page,
    pageSize: Math.max(ids.length, 25),
    similarTo: similarId,
  };
}
