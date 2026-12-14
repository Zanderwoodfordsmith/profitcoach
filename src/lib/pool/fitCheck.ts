/**
 * Fit on every person in a coach's lists (job 278, 23 Nov). Ava labels people
 * Good, OK or Bad as they come in (the import tick, 100 a minute) or when the
 * coach asks, with their own rules if they like (Check fit, Ask Ava); the coach
 * or BCA can change any label, and Ava never overwrites a person's call. One person can sit on the Pool and on several lists, so a
 * label writes through to every row with their identity.
 */

import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";
import { withOpenDrafts } from "@/lib/launch/drafts";
import { hasListBox, judgePeople, listBrief, type FitAsk } from "@/lib/launch/listQuality";
import { ensurePracticeKnowledge } from "@/lib/practiceKnowledge/store";
import { canonicalLinkedInProfileUrl } from "@/lib/salesNavigator/linkedinUrl";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { normalizeLinkedInProfileUrl } from "@/lib/unipile/linkedinUrl";

import { IDEAL_CLIENT_TAG } from "@/lib/prospects/tagAppearance";
import { normalizeProspectTags } from "@/lib/prospects/tagNormalize";

import { linkedInSlugFromUrl } from "./outreachStatus";

import type { FitLabel } from "./fit";

/** Ava labels people who came in from this day on; older people only when the coach asks. */
export const FIT_LABELS_FROM = "2026-11-23T00:00:00Z";
/** People per AI call, and calls at once. */
const BATCH = 25;
const AT_ONCE = 4;
/** Ids in one database request, so it stays short enough. */
const IDS_AT_ONCE = 200;

type PersonRow = {
  id: string;
  coach_id: string;
  identity_key: string | null;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  company: string | null;
  linkedin_url: string | null;
  industry: string | null;
  source: string | null;
  team_size: string | null;
  fit_by: string | null;
};

const PERSON_SELECT = "id, coach_id, identity_key, full_name, first_name, last_name, job_title, company, linkedin_url, industry, source, team_size, fit_by";

/** LinkedIn addresses of everyone marked Bad, so campaigns can leave them out. */
export async function loadBadFitLinkedInUrls(coachId: string): Promise<Set<string>> {
  const page = await fetchAllSupabasePages<{ linkedin_url: string | null }>((from, to) =>
    supabaseAdmin
      .from("coach_lead_list_items")
      .select("linkedin_url")
      .eq("coach_id", coachId)
      .eq("fit", "bad")
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (page.error) throw new Error(page.error.message || "Could not load Bad fit people.");
  const urls = new Set<string>();
  for (const row of page.data) {
    const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
    if (url) urls.add(url);
  }
  return urls;
}

async function identityKeysFor(coachId: string, itemIds: string[]): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("identity_key")
    .eq("coach_id", coachId)
    .in("id", itemIds);
  if (error) throw new Error(error.message);
  return [...new Set((data ?? []).map((row) => row.identity_key as string | null).filter((k): k is string => Boolean(k)))];
}

/** The coach or BCA sets a fit (null clears it, so Ava may label them again). Returns people changed. */
export async function setPeopleFit(coachId: string, itemIds: string[], fit: FitLabel | null): Promise<number> {
  if (!itemIds.length) return 0;
  const keys = await identityKeysFor(coachId, itemIds);
  const patch = { fit, fit_why: null, fit_by: fit ? "person" : null, fit_at: fit ? new Date().toISOString() : null };
  for (let i = 0; i < keys.length; i += 200) {
    const { error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .update(patch)
      .eq("coach_id", coachId)
      .in("identity_key", keys.slice(i, i + 200));
    if (error) throw new Error(error.message);
  }
  // Rows without an identity key (older imports) by id.
  const { error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .update(patch)
    .eq("coach_id", coachId)
    .in("id", itemIds)
    .is("identity_key", null);
  if (error) throw new Error(error.message);
  return keys.length || itemIds.length;
}

/** Headline and the company's LinkedIn industry from the lead cache, by LinkedIn address. */
async function profileWords(urls: (string | null)[]): Promise<Map<string, { headline: string; industry: string }>> {
  const keys = [...new Set(urls.map((url) => canonicalLinkedInProfileUrl(url)).filter((url): url is string => Boolean(url)))];
  const out = new Map<string, { headline: string; industry: string }>();
  for (let i = 0; i < keys.length; i += 40) {
    const { data } = await supabaseAdmin
      .from("leadrocks_leads")
      .select("linkedin_url, industry, raw")
      .in("linkedin_url", keys.slice(i, i + 40));
    for (const row of data ?? []) {
      const key = canonicalLinkedInProfileUrl(String(row.linkedin_url ?? ""));
      if (!key || out.has(key)) continue;
      const raw = row.raw && typeof row.raw === "object" ? (row.raw as Record<string, unknown>) : {};
      out.set(key, {
        headline: typeof raw.headline === "string" ? raw.headline : "",
        industry: typeof row.industry === "string" ? row.industry : "",
      });
    }
  }
  return out;
}

/** Most of the coach's own calls Ava reads as examples. */
const EXAMPLES_MAX = 40;

/**
 * The coach's own calls (Check fit, job 285) as examples for Ava, newest
 * first, one per person. Empty when they haven't sorted anyone themselves.
 */
async function coachExamples(coachId: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("identity_key, id, job_title, company, industry, fit, fit_why, tags")
    .eq("coach_id", coachId)
    .eq("fit_by", "person")
    .not("fit", "is", null)
    .order("fit_at", { ascending: false })
    .limit(EXAMPLES_MAX * 3);
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const r of data ?? []) {
    const key = (r.identity_key as string | null) ?? (r.id as string);
    if (seen.has(key) || lines.length >= EXAMPLES_MAX) continue;
    seen.add(key);
    const vip = Array.isArray(r.tags) && r.tags.some((t) => String(t).toLowerCase() === "vip");
    const label = vip ? "GOOD (VIP)" : String(r.fit).toUpperCase();
    const why = r.fit_why && r.fit_why !== "VIP" ? ` | their reason: ${r.fit_why}` : "";
    lines.push(`- ${label} | ${r.job_title || "?"} at ${r.company || "?"}${r.industry ? ` (${r.industry})` : ""}${why}`);
  }
  if (!lines.length) return "";
  return `\n\nHow the coach sorted people themselves. Follow their lead: when these clash with the rules below, the coach is right. Rate people like these the same way.\n${lines.join("\n")}`;
}

/**
 * Ava's briefs; null when the list box is empty (nothing to judge against).
 * Cold: the coach's list box plus their own calls. Warm (their LinkedIn
 * connections, 3 Dec): the list box for context only, without their calls,
 * which were made against the niche.
 */
type Briefs = { cold: string; warm: string };
async function coachBrief(coachId: string): Promise<Briefs | null> {
  const row = await withOpenDrafts(coachId, await ensurePracticeKnowledge(coachId));
  if (!hasListBox(row)) return null;
  const base = listBrief(row);
  return { warm: base, cold: base + (await coachExamples(coachId).catch(() => "")) };
}

/**
 * Ids of the rows whose person is one of the coach's own LinkedIn connections
 * (not someone who accepted one of their campaign invites). Those are judged
 * as warm contacts: any owner-led firm, not only the niche.
 */
async function warmRowIds(coachId: string, rows: PersonRow[]): Promise<Set<string>> {
  const slugOf = new Map<string, string>();
  for (const r of rows) {
    const slug = linkedInSlugFromUrl(normalizeLinkedInProfileUrl(String(r.linkedin_url ?? "")) || r.linkedin_url);
    if (slug) slugOf.set(r.id, slug);
  }
  const slugs = [...new Set(slugOf.values())];
  const known = new Set<string>();
  for (let i = 0; i < slugs.length; i += 200) {
    const part = slugs.slice(i, i + 200);
    // Stored as LinkedIn gives it; the slugs here are lower case and decoded.
    const { data } = await supabaseAdmin
      .from("coach_network_connections")
      .select("public_identifier")
      .eq("coach_id", coachId)
      .eq("from_campaign", false)
      .in("public_identifier", [...new Set([...part, ...part.map((s) => encodeURIComponent(s))])]);
    for (const row of data ?? []) {
      const pid = String(row.public_identifier ?? "");
      known.add(pid.toLowerCase());
      try {
        known.add(decodeURIComponent(pid).toLowerCase());
      } catch {
        /* keep the raw one */
      }
    }
  }
  return new Set([...slugOf].filter(([, slug]) => known.has(slug)).map(([id]) => id));
}

/**
 * Adds a tag to every row of these people (Pool and lists).
 * Ava only adds: once there, removing it is the coach's call.
 */
async function addTag(coachId: string, people: PersonRow[], tag: string): Promise<void> {
  if (!people.length) return;
  const keys = people.map((p) => p.identity_key).filter((k): k is string => Boolean(k));
  const ids = people.filter((p) => !p.identity_key).map((p) => p.id);
  const rows: { id: string; tags: unknown }[] = [];
  if (keys.length) {
    const { data } = await supabaseAdmin.from("coach_lead_list_items").select("id, tags").eq("coach_id", coachId).in("identity_key", keys);
    rows.push(...(data ?? []));
  }
  if (ids.length) {
    const { data } = await supabaseAdmin.from("coach_lead_list_items").select("id, tags").eq("coach_id", coachId).in("id", ids);
    rows.push(...(data ?? []));
  }
  await Promise.all(
    rows.map(async (row) => {
      const tags = Array.isArray(row.tags) ? row.tags.map(String) : [];
      if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
      const { error } = await supabaseAdmin
        .from("coach_lead_list_items")
        .update({ tags: normalizeProspectTags([...tags, tag]) })
        .eq("id", row.id);
      if (error) throw new Error(error.message);
    })
  );
}

/** What the coach asked for in this check, and whether to mark fit or only add tags. */
type Asked = { ask: FitAsk; markFit: boolean };
type Judged = { row: PersonRow; fit: FitLabel; tags: string[] };

/**
 * Ava labels these people (one row per person) and writes it to every list
 * they're on. `judged` gets her answer on each person, for her to report.
 */
async function labelRows(coachId: string, briefs: Briefs, rows: PersonRow[], asked?: Asked, judged?: Judged[]): Promise<number> {
  const words = await profileWords(rows.map((r) => r.linkedin_url));
  const warm = await warmRowIds(coachId, rows).catch(() => new Set<string>());
  const batches: { rows: PersonRow[]; warm: boolean }[] = [];
  for (const isWarm of [true, false]) {
    const group = rows.filter((r) => warm.has(r.id) === isWarm);
    for (let i = 0; i < group.length; i += BATCH) batches.push({ rows: group.slice(i, i + BATCH), warm: isWarm });
  }
  let labelled = 0;
  for (let i = 0; i < batches.length; i += AT_ONCE) {
    await Promise.all(
      batches.slice(i, i + AT_ONCE).map(async ({ rows: batch, warm: isWarm }) => {
        const people = batch.map((r) => {
          const found = words.get(canonicalLinkedInProfileUrl(r.linkedin_url) ?? "");
          // A Google Maps business with no person yet: its "title" is the category (Plumber), not a job.
          if (!r.linkedin_url) {
            const business = r.company || r.full_name || "?";
            return {
              name: business,
              role: `Business listing${r.job_title ? ` (${r.job_title})` : ""}`,
              company: business,
              headline: "",
              industry: r.industry || "",
            };
          }
          return {
            name: r.full_name || [r.first_name, r.last_name].filter(Boolean).join(" ") || "?",
            role: r.job_title ?? "",
            company: r.company ?? "",
            headline: found?.headline ?? "",
            // A connection's firm size (from Sales Navigator, 3 Dec) tells an owner-led firm from a big company.
            industry: [found?.industry || r.industry || "", isWarm && r.team_size ? `${r.team_size} staff` : ""].filter(Boolean).join(", "),
          };
        });
        const { verdicts } = await judgePeople(isWarm ? briefs.warm : briefs.cold, people, { warm: isWarm, ask: asked?.ask });
        // Ava didn't answer at all: leave them for the next run.
        if (verdicts.every((v) => !v)) return;
        const at = new Date().toISOString();
        batch.forEach((row, j) => {
          const v = verdicts[j];
          if (v) judged?.push({ row, fit: v.fit, tags: v.tags });
        });
        if (asked) {
          // One tag at a time: the same person can get two.
          for (const { tag } of asked.ask.tags ?? []) {
            await addTag(coachId, batch.filter((_, j) => verdicts[j]?.tags.includes(tag)), tag);
          }
          if (!asked.markFit) return;
        }
        await Promise.all(
          batch.map(async (r, j) => {
            const v = verdicts[j];
            // One she skipped is marked as looked at (no label), so the tick doesn't keep picking them up.
            const patch = v
              ? { fit: v.fit, fit_why: v.why || null, fit_by: "ava", fit_at: at }
              : { fit_by: "ava", fit_at: at };
            let q = supabaseAdmin.from("coach_lead_list_items").update(patch).eq("coach_id", coachId).or("fit_by.is.null,fit_by.eq.ava");
            q = r.identity_key ? q.eq("identity_key", r.identity_key) : q.eq("id", r.id);
            const { error } = await q;
            if (!error && v) labelled += 1;
          })
        );
        // A connection who is also right in the niche: Ideal Client, where the coach picks VIPs from.
        if (isWarm && !asked) await addTag(coachId, batch.filter((_, j) => verdicts[j]?.ideal), IDEAL_CLIENT_TAG).catch(() => undefined);
      })
    );
  }
  return labelled;
}

/** One row per person: the same person on the Pool and a list is checked once. */
function onePerPerson(rows: PersonRow[]): PersonRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.coach_id}|${r.identity_key ?? r.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const NO_FIT_BRIEF = "Fill in Who goes on your list first (Your Ideal Client on the Blueprint), so Ava knows who fits.";

/** A row's "Ask Ava to check": the usual rules, skipping anyone a person has labelled. */
export async function checkPeopleFit(coachId: string, itemIds: string[]): Promise<number> {
  const brief = await coachBrief(coachId);
  if (!brief) throw new Error(NO_FIT_BRIEF);
  const { data, error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select(PERSON_SELECT)
    .eq("coach_id", coachId)
    .in("id", itemIds.slice(0, IDS_AT_ONCE))
    .or("fit_by.is.null,fit_by.eq.ava");
  if (error) throw new Error(error.message);
  return labelRows(coachId, brief, onePerPerson((data ?? []) as PersonRow[]));
}

/** Most people one go of a check the coach asked Ava for covers; she carries on with the rest. */
export const ASKED_FIT_MAX = 400;

export type AskedFitResult = {
  checked: number;
  good: number;
  ok: number;
  bad: number;
  /** The coach had set these by hand, so their fit was left alone. */
  kept: number;
  /** Ava gave no answer. */
  unanswered: number;
  tagged: { tag: string; count: number; examples: string[] }[];
  badExamples: string[];
  /** Marked Bad but already in a campaign: marking alone doesn't take them out. */
  badInCampaigns: { campaign_id: string; campaign: string; people: number }[];
};

/** Campaigns that could still message these people (marking Bad only stops them being added). */
async function campaignsWith(coachId: string, rows: PersonRow[]): Promise<AskedFitResult["badInCampaigns"]> {
  const urls = [...new Set(rows.map((r) => normalizeLinkedInProfileUrl(String(r.linkedin_url ?? ""))).filter((u): u is string => Boolean(u)))];
  const counts = new Map<string, number>();
  for (let i = 0; i < urls.length; i += 100) {
    const { data, error } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("campaign_id")
      .eq("coach_id", coachId)
      .in("linkedin_url", urls.slice(i, i + 100))
      .not("status", "in", "(completed,failed,paused)");
    if (error) throw new Error(error.message);
    for (const lead of data ?? []) counts.set(lead.campaign_id as string, (counts.get(lead.campaign_id as string) ?? 0) + 1);
  }
  if (!counts.size) return [];
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, name")
    .eq("coach_id", coachId)
    .neq("status", "archived")
    .in("id", [...counts.keys()]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ campaign_id: c.id as string, campaign: c.name as string, people: counts.get(c.id as string) ?? 0 }));
}

/**
 * A check with the coach's own rules (14 Dec), asked for in Ava's chat. What
 * they say wins; the Ideal Client box and the usual rules fill the gaps.
 * Their own calls on fit stay, but tags go on everyone who matches.
 */
export async function checkPeopleAsAsked(coachId: string, itemIds: string[], asked: Asked): Promise<AskedFitResult> {
  const ask = asked.ask;
  const own = Boolean(ask.good || ask.bad || ask.titles || ask.tags?.length);
  const row = await withOpenDrafts(coachId, await ensurePracticeKnowledge(coachId));
  const filled = hasListBox(row);
  if (!filled && !own) throw new Error(NO_FIT_BRIEF);
  const base = filled ? listBrief(row) : "Not filled in yet. Go by what the coach asked for below.";
  const briefs: Briefs = { warm: base, cold: base + (await coachExamples(coachId).catch(() => "")) };

  const found: PersonRow[] = [];
  const ids = itemIds.slice(0, ASKED_FIT_MAX);
  for (let i = 0; i < ids.length; i += IDS_AT_ONCE) {
    const { data, error } = await supabaseAdmin
      .from("coach_lead_list_items")
      .select(PERSON_SELECT)
      .eq("coach_id", coachId)
      .in("id", ids.slice(i, i + IDS_AT_ONCE));
    if (error) throw new Error(error.message);
    found.push(...((data ?? []) as PersonRow[]));
  }
  const people = onePerPerson(found);
  const keeps = (r: PersonRow) => asked.markFit && r.fit_by === "person";
  // Nothing to write on someone set by hand unless there are tags.
  const rows = ask.tags?.length ? people : people.filter((r) => !keeps(r));
  const judged: Judged[] = [];
  await labelRows(coachId, briefs, rows, own ? asked : undefined, judged);

  const name = (r: PersonRow) => {
    const who = r.full_name || [r.first_name, r.last_name].filter(Boolean).join(" ") || r.company || "?";
    return r.company && r.company !== who ? `${who} (${r.company})` : who;
  };
  const marked = asked.markFit ? judged.filter((j) => !keeps(j.row)) : [];
  const bad = marked.filter((j) => j.fit === "bad");
  return {
    checked: judged.length,
    good: marked.filter((j) => j.fit === "good").length,
    ok: marked.filter((j) => j.fit === "ok").length,
    bad: bad.length,
    kept: people.filter(keeps).length,
    unanswered: rows.length - judged.length,
    tagged: (ask.tags ?? []).map(({ tag }) => {
      const who = judged.filter((j) => j.tags.includes(tag));
      return { tag, count: who.length, examples: who.slice(0, 6).map((j) => name(j.row)) };
    }),
    badExamples: bad.slice(0, 6).map((j) => name(j.row)),
    badInCampaigns: await campaignsWith(coachId, bad.map((j) => j.row)),
  };
}

/**
 * The import tick: people new since Ava started labelling (job 278) who have
 * a LinkedIn profile and no label yet, up to `limit` a minute. Coaches whose
 * list box is empty wait until it's filled in.
 */
export async function labelNewPeopleFit(limit = 100): Promise<number> {
  const waiting: string[] = [];
  let labelled = 0;
  // Each round skips coaches with no list box; enough rounds that they can't hold up everyone behind (30 Nov: a dozen or more held up Jack). It stops early when nobody is left.
  for (let round = 0; round < 100 && labelled < limit; round += 1) {
    let q = supabaseAdmin
      .from("coach_lead_list_items")
      .select(PERSON_SELECT)
      .is("fit", null)
      .is("fit_by", null)
      .not("linkedin_url", "is", null)
      .gte("created_at", FIT_LABELS_FROM)
      .order("created_at", { ascending: true })
      .limit(limit * 2);
    if (waiting.length) q = q.not("coach_id", "in", `(${waiting.join(",")})`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = onePerPerson((data ?? []) as PersonRow[]);
    if (!rows.length) break;
    const byCoach = new Map<string, PersonRow[]>();
    for (const r of rows) byCoach.set(r.coach_id, [...(byCoach.get(r.coach_id) ?? []), r]);
    for (const [coachId, people] of byCoach) {
      if (labelled >= limit) break;
      const brief = await coachBrief(coachId).catch(() => null);
      if (!brief) {
        waiting.push(coachId);
        continue;
      }
      labelled += await labelRows(coachId, brief, people.slice(0, limit - labelled));
    }
  }
  return labelled;
}

/** Most people one re-sort covers. */
export const RERATE_MAX = 600;

/**
 * After the coach sorts people in Check fit (job 285): Ava re-sorts everyone
 * else on that list with their calls as examples. Never touches a person's own call.
 */
export async function rerateListFit(coachId: string, listId: string): Promise<number> {
  const brief = await coachBrief(coachId);
  if (!brief) return 0;
  const page = await fetchAllSupabasePages<PersonRow>((from, to) =>
    supabaseAdmin
      .from("coach_lead_list_items")
      .select(PERSON_SELECT)
      .eq("coach_id", coachId)
      .eq("list_id", listId)
      .or("fit_by.is.null,fit_by.eq.ava")
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (page.error) throw new Error(page.error.message || "Could not load the list.");
  const rows = onePerPerson(page.data).slice(0, RERATE_MAX);
  return labelRows(coachId, brief, rows);
}
