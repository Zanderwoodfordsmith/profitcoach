/**
 * Lead list quality (job 271, 23 Nov): before anything is imported, pull a
 * page of people from each Sales Navigator search and have Ava check 30 of
 * them against the coach's "Who goes on your list" box. Lists are then ranked
 * by listScore (people who fit, less half the ones who don't), so a big,
 * clean list goes first and a small or noisy one drops down.
 *
 * Job 278: each person is Good, OK or Bad (the same labels the Pool uses),
 * and a weak list gets one fix the way Zander's Find More Prospects With
 * Keyword Search lesson does it: compare how the people who fit word their
 * profiles against the misfits, then leave words out or add them.
 */

import { generateCampaignJson } from "@/lib/firstCampaign/generateJson";
import { asFitLabel, type FitLabel } from "@/lib/pool/fit";
import { listValue, textValue } from "@/lib/practiceKnowledge/sourced";
import type { PracticeKnowledgeRow, Sourced } from "@/lib/practiceKnowledge/types";
import { findPracticeKnowledge } from "@/lib/practiceKnowledge/store";
import { linkedInSearch } from "@/lib/unipile/client";
import { salesNavSearchAccount } from "@/lib/unipile/linkedinSearchAccount";
import { nextUnipileUrlSearchCursor, salesNavUrlForUnipile } from "@/lib/unipile/linkedinSearchCursor";

import type { ListPerson, ListQuality, ProspectSearchDraft } from "./jobActivity";

/** People Ava checks per list (30 Nov: 30, up from 10, so 6 in 10 against 4 in 10 isn't luck). */
export const QUALITY_SAMPLE = 30;
/** A check this short (LinkedIn stopped answering part way) is noise: it can't drop, fix or replace a list. */
export const MIN_CHECKED = Math.ceil(QUALITY_SAMPLE * 0.6);

function text(v: unknown, max = 160): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** The writing rules: never an em dash. */
function noDashes(s: string): string {
  return s.replace(/\s*[—–]\s*/g, ", ");
}

function personOf(item: Record<string, unknown>): ListPerson | null {
  const name = text(item.name, 80);
  if (!name) return null;
  const positions = Array.isArray(item.current_positions) ? (item.current_positions as Record<string, unknown>[]) : [];
  const job = positions[0] ?? {};
  const industry = Array.isArray(job.industry) ? text(job.industry[0], 80) : text(job.industry, 80);
  const companyId = text(job.company_id, 20);
  return {
    name,
    role: text(job.role, 80),
    company: text(job.company, 80),
    location: text(item.location, 80),
    headline: text(item.headline),
    url: text(item.public_profile_url, 300),
    ...(industry ? { industry } : {}),
    ...(companyId ? { companyId } : {}),
  };
}

/** n people spread across the page, so the check isn't only the top few results. */
function spread<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  if (n === 1) return [list[Math.floor(list.length / 2)]!];
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]!);
}

/** LinkedIn shows at most 2,500 people a search; a page is 25. */
const LINKEDIN_SHOWS = 2_500;
const PAGE = 25;

/** One page of a search from this place in the list, with each person's place. Null when LinkedIn won't answer; throttled when it asks us to slow down. */
async function searchPage(
  accountId: string,
  url: string,
  start: number
): Promise<{ total: number | null; people: ListPerson[] } | { throttled: true } | null> {
  const res = await linkedInSearch({
    account_id: accountId,
    url: salesNavUrlForUnipile(url),
    limit: PAGE,
    timeoutMs: 30_000,
    ...(start > 0 ? { cursor: nextUnipileUrlSearchCursor({ accountId, url, start, limit: PAGE }) } : {}),
  }).catch(() => null);
  if (res && !res.ok && res.status === 429) return { throttled: true };
  if (!res?.ok) return null;
  const total = res.data?.paging?.total_count;
  const people: ListPerson[] = [];
  (res.data?.items ?? []).forEach((item: Record<string, unknown>, i: number) => {
    const person = personOf(item);
    if (person) people.push({ ...person, at: start + i + 1 });
  });
  return { total: typeof total === "number" ? total : null, people };
}

/**
 * How many people a search finds and 30 of them, before anything is imported.
 * LinkedIn puts its best matches first, so the top page is the cleanest part
 * of any list (Zander, 23 Nov: Tea and coffee scored 10/10 on its top page,
 * while its middle held cafés, coffee vans and afternoon teas). So Ava's 30
 * come from the start, the middle and the end of what LinkedIn shows: three
 * LinkedIn calls a list instead of one. Null size when LinkedIn won't say.
 */
export async function searchSample(
  accountId: string | null,
  url: string
): Promise<{ size: number | null; people: ListPerson[]; throttled: boolean }> {
  if (!accountId) return { size: null, people: [], throttled: false };
  const first = await searchPage(accountId, url, 0);
  if (!first) return { size: null, people: [], throttled: false };
  if ("throttled" in first) return { size: null, people: [], throttled: true };
  const pageOf = (r: Awaited<ReturnType<typeof searchPage>>) => (r && "people" in r ? r.people : []);
  const shown = Math.min(first.total ?? first.people.length, LINKEDIN_SHOWS);
  if (shown <= PAGE * 3) {
    // A small list: read it all and spread the 30 across it.
    const rest = await Promise.all(
      Array.from({ length: Math.ceil(shown / PAGE) - 1 }, (_, i) => searchPage(accountId, url, (i + 1) * PAGE))
    );
    return {
      size: first.total,
      people: spread([...first.people, ...rest.flatMap(pageOf)], QUALITY_SAMPLE),
      throttled: rest.some((r) => r && "throttled" in r),
    };
  }
  const [middle, end] = await Promise.all([
    searchPage(accountId, url, Math.max(PAGE, Math.floor(shown / 2) - Math.floor(PAGE / 2))),
    searchPage(accountId, url, Math.max(PAGE * 2, shown - PAGE)),
  ]);
  const seen = new Set<string>();
  const third = QUALITY_SAMPLE / 3;
  const people = [...spread(first.people, third), ...spread(pageOf(middle), third), ...spread(pageOf(end), third)].filter((p) => {
    const key = p.url || p.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { size: first.total, people, throttled: [middle, end].some((r) => r && "throttled" in r) };
}

/** Run fn over items a few at a time, so LinkedIn isn't asked for too much at once (23 Nov: it said 429). */
export async function inBatches<T, R>(items: T[], size: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map((item, j) => fn(item, i + j)))));
  }
  return out;
}

/** A list box answer as text. Some boxes hold a list, some a line of text. */
function either(v: unknown): string {
  const value = (v as { value?: unknown } | null)?.value;
  return Array.isArray(value) ? listValue(v as Sourced<string[]>).join("; ") : textValue(v as Sourced<string> | null);
}

/** The list box says what the coach's clients do, so Ava has something to judge fit against. */
export function hasListBox(row: PracticeKnowledgeRow): boolean {
  return Boolean(either((row.payload.market as Record<string, unknown>).list_sectors).trim());
}

/** The coach's "Who goes on your list" box in a few lines, for Ava's fit checks. */
export function listBrief(row: PracticeKnowledgeRow): string {
  const market = row.payload.market as Record<string, unknown>;
  return [
    `What their business does: ${either(market.list_sectors) || "?"}`,
    `How big: ${either(market.list_size) || "owner-led, 1 to 200 staff"}`,
    `Where: ${either(market.list_where) || "United Kingdom"}`,
    either(market.list_leave_out) ? `Leave out: ${either(market.list_leave_out)}` : "",
    either(market.buyer_roles) ? `Who we talk to: ${either(market.buyer_roles)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Who fits: the same three labels for the 30-person list check and for every person in the Pool. */
export const FIT_RULES = `Label each person "good", "ok" or "bad":
- "good": they own or run the business (owner, founder, co-founder, managing director, CEO, managing partner, or a title the list box names), and it's clearly a real firm in the coach's market.
- "ok": probably right, but you can't be sure from what's here: the title is vague, or the company could be in the market but its name and headline don't say.
- "bad": not a fit. They don't own or run it, or the business is a shop, café, wholesaler, distributor, agency, consultant, coach, recruiter, student or side project (unless the list box asks for that), or it's outside the coach's market, or the list box says to leave it out.
When "What their business does" names wholesalers, distributors, merchants, importers or any other kind of business, a firm of that kind is in the market: never mark it bad for not making things (Paul O'Rourke-Walker's distributors, 4 Dec).
The coach's market is the broad kind of business, not their exact niche (Zander, 3 Dec). If the list box says manufacturers, any firm that makes things fits, whatever it makes (clothing, furniture, food, chemicals, machinery). A firm is only outside the market when it's a different kind of business altogether, such as a shop, a service firm or a software house.
Judge from the company name, their role, their headline and the company's LinkedIn industry. Location and staff size are already filtered; ignore them unless clearly wrong. Someone who also has another job still fits if they own or run a business in the market. In a small UK firm a "Director" is usually an owner, so that title alone is never a reason for "bad".
A line whose role is "Business listing" is a business from Google Maps with no person found yet: judge only the business (good when it's clearly in the market, ok when unsure, bad when it isn't), never the role.`;

/**
 * Who fits among people the coach is already connected to on LinkedIn (3 Dec,
 * Bruce Alexander): any owner-led firm they could coach, whatever it does.
 * The coach's niche is for cold searches; a warm contact outside it is still
 * a good client, and a VIP to look for.
 */
export const WARM_FIT_RULES = `These people are already connected to the coach on LinkedIn, so they know them. Ignore the coach's niche: any kind of business counts. The question is only whether they could be a coaching client.
Label each person "good", "ok" or "bad":
- "good": they own or run a real business (owner, founder, co-founder, managing director, CEO, group CEO, managing partner, chair of their own firm, or a "Director" of a small firm), in any sector: manufacturing, property, tech, hospitality, retail, and service firms with staff such as agencies, consultancies, recruiters and search firms, law firms and accountants.
- "ok": probably right, but you can't be sure from what's here: the title is vague, they're a non-executive director (always "ok", never "bad", for that alone), or it's unclear whether it's a real firm or a big corporate.
- "bad": they don't own or run a business (an employee, a manager in a big company, a "Managing Director, International" of a large brand), or they're retired or a student, or they work in the coach's own trade (business coach, business adviser, mentor, CEO peer group such as Vistage or Business Doctors), or it's a one-person consultancy or side project, an investor or fund, a charity, public body or trade body.
Judge from the company name, their role, their headline and the company's LinkedIn industry. Someone who also has another job still fits if they own or run a business.
Also say whether each "good" person is the coach's ideal client: "ideal": true only when their firm is clearly in the coach's niche above (what their business does, and not something it says to leave out). Everyone else "ideal": false.`;

/** One line per person for Ava: number, name, role at company (LinkedIn industry), headline. */
export function personLines(people: Pick<ListPerson, "name" | "role" | "company" | "headline" | "industry">[]): string {
  return people
    .map((p, i) => `${i + 1}. ${p.name} | ${p.role || "?"} at ${p.company || "?"}${p.industry ? ` (${p.industry})` : ""} | ${p.headline || ""}`)
    .join("\n");
}

type Verdicts = { people?: { n?: number; fit?: unknown; why?: string; ideal?: unknown; match?: unknown; tags?: unknown }[]; note?: string };

/**
 * What the coach told Ava for one check (14 Dec): who's good, who isn't, job
 * titles, and tags to add. Anything left out falls back to the usual rules.
 */
export type FitAsk = { good?: string; bad?: string; titles?: string; tags?: { tag: string; who: string }[] };

function askedLines(ask: FitAsk): string {
  const tags = ask.tags ?? [];
  return `

What the coach asked for this time. This wins over everything above, including the rule on job titles and any niche. Where it says nothing about someone, use the rules above.
${[
  ask.good ? `Good: ${ask.good}` : "",
  ask.bad ? `Bad: ${ask.bad}` : "",
  ask.titles ? `Job titles to look for (these count as the right person, even if they don't own the business): ${ask.titles}` : "",
  ask.good || ask.bad
    ? `Also give every person "match": ${[ask.bad && `"bad" when they or their firm are what Bad describes`, ask.good && `"good" when their firm is the kind Good describes`, `"neither" for anything else, or when you can't tell`].filter(Boolean).join(", ")}.${ask.good && ask.bad ? ` Someone who matches both is "bad".` : ""}`
    : "",
  ...tags.map((t) => `Tag "${t.tag}": ${t.who}`),
]
  .filter(Boolean)
  .join("\n")}${
    tags.length
      ? `\nGive every person a "tags" list: each tag above that clearly applies to them, spelt exactly as written, or [] for none. Tags are separate from fit.`
      : ""
  }`;
}

/** Ava's Good, OK or Bad for each person, in order. Null where she gave no answer. */
export async function judgePeople(
  brief: string,
  people: Pick<ListPerson, "name" | "role" | "company" | "headline" | "industry">[],
  opts: { context?: string; withNote?: boolean; warm?: boolean; ask?: FitAsk } = {}
): Promise<{ verdicts: ({ fit: FitLabel; why: string; ideal: boolean; tags: string[] } | null)[]; note: string }> {
  if (!people.length) return { verdicts: [], note: "" };
  const tagNames = (opts.ask?.tags ?? []).map((t) => t.tag);
  const example = `{"n": 1, "fit": "good", "why": "under 8 words"${opts.warm ? `, "ideal": true` : ""}${opts.ask?.good || opts.ask?.bad ? `, "match": "neither"` : ""}${tagNames.length ? `, "tags": []` : ""}}`;
  const system = `You check people ${opts.warm ? "the coach is already connected to on LinkedIn" : "from a LinkedIn Sales Navigator search"} for a Profit Coach (a business coach for owner-led firms): who should get the coach's messages.

${opts.warm ? "This coach's niche (only for \"ideal\", never for good, ok or bad)" : "Who goes on this coach's list"}:
${brief}

${opts.warm ? WARM_FIT_RULES : FIT_RULES}${opts.ask ? askedLines(opts.ask) : ""}
${
  opts.withNote
    ? `
Then a note: one short sentence in everyday words on what the bad ones have in common, or "Clean list." when almost all fit. No dashes.

Reply with JSON only:
{"people": [${example}], "note": "..."}`
    : `
Reply with JSON only:
{"people": [${example}]}`
}`;
  const user = `${opts.context ? `${opts.context}\n\n` : ""}People:
${personLines(people)}

JSON only.`;
  const { data } = await generateCampaignJson<Verdicts>({
    system,
    user,
    maxTokens: Math.min(6_000, 400 + people.length * (opts.ask ? 80 : 60)),
  }).catch(() => ({ data: null }));
  const byNumber = new Map((data?.people ?? []).map((v) => [Number(v.n), v]));
  const verdicts = people.map((_, i) => {
    const v = byNumber.get(i + 1);
    const answer = asFitLabel(v?.fit);
    if (!answer) return null;
    // Their words decide: what they called bad is always Bad, and once they've said who's good, an owner of another kind of business is OK.
    const fit = opts.ask?.bad && v?.match === "bad" ? "bad" : answer === "good" && opts.ask?.good && v?.match !== "good" ? "ok" : answer;
    const said = new Set(Array.isArray(v?.tags) ? v.tags.map((t) => String(t).trim().toLowerCase()) : []);
    return {
      fit,
      why: noDashes(text(v?.why, 80)),
      ideal: fit === "good" && v?.ideal === true,
      tags: tagNames.filter((t) => said.has(t.toLowerCase())),
    };
  });
  return { verdicts, note: noDashes(text(data?.note, 240)) };
}

/** Ava's verdict on one list's sample. Null when there's nobody to check or she couldn't answer. */
export async function judgeList(brief: string, list: { label: string; why: string }, people: ListPerson[]): Promise<ListQuality | null> {
  if (!people.length) return null;
  const { verdicts, note } = await judgePeople(brief, people, {
    context: `List: ${list.label}${list.why ? ` (${list.why})` : ""}`,
    withNote: true,
  });
  const checked = people.flatMap((p, i) => {
    const v = verdicts[i];
    return v ? [{ ...p, label: v.fit, fit: v.fit !== "bad", why: v.why }] : [];
  });
  if (!checked.length) return null;
  return {
    checked: checked.length,
    fit: checked.filter((p) => p.fit).length,
    note,
    people: checked,
    at: new Date().toISOString(),
  };
}

/** The parts of a search Ava may change when she fixes it. */
export type FixableSearch = { companyIncludes: string[]; companyExcludes: string[]; industries: string[]; keywords: string };

export type ProposedFix = {
  change: string;
  companyExcludesAdd: string[];
  companyIncludesAdd: string[];
  /** The whole new keyword string, or null to leave keywords as they are. */
  keywords: string | null;
};

/** Most tries Ava tests on one list. */
export const MAX_FIX_TRIES = 3;

const FIX_RULES = `How to fix it (Zander's method, from his Find More Prospects With Keyword Search lesson):
1. Compare the wording. Look at the company names, roles, headlines and LinkedIn industries of the good people against the bad ones. Find words the bad ones share that the good ones don't use (café, shop, tearoom, supplier, distributor, agency), and words the good ones share that the bad ones don't (manufacturer, producer, brand, roaster, distillery).
2. Only act on a pattern: at least 2 bad people share it. One odd person is not a pattern.
3. Give up to ${MAX_FIX_TRIES} different tries. Each one is tested on LinkedIn (counted, and ${QUALITY_SAMPLE} new people checked from the top, middle and end), and only the best goes in, so make them different kinds:
   a. Company-name words to leave out. They only check the company name, so they're the safest (agency, marketing, wholesale, distribution, merchants, café, tearoom).
   b. A keyword NOT. The keyword bar searches the whole profile (headline, about, past jobs), so it also catches a café whose name doesn't say café: NOT (shop OR café OR cafe OR "coffee shop" OR tearoom). Careful with words good firms use too: a brand may say "supplier to Waitrose", so NOT supplier can cut good people. The test will show it.
   c. A keyword the good ones use, to keep only them: (manufacturer OR manufacturing OR producer OR brand). This makes a list much smaller, so it's a test: it only goes in if the list stays big enough. You can join b and c: (manufacturer OR producer) NOT (shop OR café).
   Any try may also add a company-name word the good ones share that the search hasn't got (only on a list that already uses company-name words).
4. Write keywords the way LinkedIn reads them: AND, OR and NOT in capitals, quotes round phrases ("coffee shop"), brackets to group. If the list already has keywords, keep what they ask for and add to it.
5. Never change job titles, location, staff size or the industry.
6. If the bad ones can't be told apart by words (for example wine merchants and wineries both say "wines"), say so and give no tries.`;

/** Up to 3 different fixes to test on a weak list, from how the good and bad people word their profiles. Null when Ava couldn't answer. */
export async function proposeListFixes(
  brief: string,
  list: { label: string; why: string },
  search: FixableSearch,
  quality: ListQuality
): Promise<{ pattern: string; tries: ProposedFix[] } | { none: string } | null> {
  const people = quality.people.filter((p) => p.label);
  if (!people.some((p) => p.label === "bad")) return null;
  const system = `You fix a LinkedIn Sales Navigator search for a Profit Coach (a business coach for owner-led firms) before it's imported. Ava checked people from it and some don't fit.

Who goes on this coach's list:
${brief}

${FIX_RULES}

Reply with JSON only:
{"none": false, "pattern": "what the bad ones share, under 15 words, everyday words, no dashes", "tries": [{"companyExcludesAdd": [], "companyIncludesAdd": [], "keywords": null}]}
In each try, "keywords" is null to leave them as they are, or the whole new keyword string. When there's no clear pattern you can filter, set "none": true, say why in "pattern", and give no tries.`;
  const user = `List: ${list.label}${list.why ? ` (${list.why})` : ""}
Company name has: ${search.companyIncludes.join(", ") || "(none)"}
Company name leaves out: ${search.companyExcludes.join(", ") || "(none)"}
Industry: ${search.industries.join(", ") || "(none)"}
Keywords: ${search.keywords || "(none)"}

People Ava checked:
${people.map((p, i) => `${i + 1}. ${p.label!.toUpperCase()} | ${p.role || "?"} at ${p.company || "?"}${p.industry ? ` (${p.industry})` : ""} | ${p.headline || ""}${p.label === "bad" && p.why ? ` | why bad: ${p.why}` : ""}`).join("\n")}

JSON only.`;
  const { data } = await generateCampaignJson<{
    none?: boolean;
    pattern?: string;
    tries?: { companyExcludesAdd?: unknown; companyIncludesAdd?: unknown; keywords?: unknown }[];
  }>({ system, user, maxTokens: 2_000 }).catch(() => ({ data: null }));
  if (!data) return null;
  const pattern = noDashes(text(data.pattern, 160));
  const words = (v: unknown, have: string[]) => {
    const seen = new Set(have.map((w) => w.toLowerCase()));
    return (Array.isArray(v) ? v : [])
      .map((w) => text(w, 40))
      .filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()))
      .slice(0, 8);
  };
  const seenTries = new Set<string>();
  const tries: ProposedFix[] = [];
  for (const t of (data.none ? [] : data.tries ?? []).slice(0, MAX_FIX_TRIES)) {
    const companyExcludesAdd = words(t.companyExcludesAdd, search.companyExcludes);
    // A new company-name word only on a list that already leads with company names.
    const companyIncludesAdd = search.companyIncludes.length ? words(t.companyIncludesAdd, search.companyIncludes) : [];
    let keywords = typeof t.keywords === "string" ? text(t.keywords, 300) : "";
    if (keywords === search.keywords) keywords = "";
    if (!companyExcludesAdd.length && !companyIncludesAdd.length && !keywords) continue;
    const key = JSON.stringify([companyExcludesAdd, companyIncludesAdd, keywords]);
    if (seenTries.has(key)) continue;
    seenTries.add(key);
    // Said the same way every time, in plain words.
    const change = [
      companyExcludesAdd.length ? `left out companies named ${companyExcludesAdd.join(", ")}` : "",
      companyIncludesAdd.length ? `added companies named ${companyIncludesAdd.join(", ")}` : "",
      keywords ? `keywords ${keywords}` : "",
    ]
      .filter(Boolean)
      .join("; ");
    tries.push({
      change: change.charAt(0).toUpperCase() + change.slice(1),
      companyExcludesAdd,
      companyIncludesAdd,
      keywords: keywords || null,
    });
  }
  if (!tries.length) return { none: pattern || "No words set the misfits apart." };
  return { pattern, tries };
}

/**
 * How good a list is (Zander, 30 Nov): the people who fit, less half the ones
 * who don't, because a wrong person still uses up an invite. So 1,000 at 6/10
 * (400) beats 1,500 at 4/10 (150), and 1,000 at 8/10 (700) beats 300 at 10/10
 * (300). It reaches zero at a third fitting, about where a list is dropped.
 */
export const WRONG_PERSON_COST = 0.5;
export function listScore(search: Pick<ProspectSearchDraft, "size" | "quality">): number {
  if (search.size === null) return -Infinity;
  const q = search.quality;
  if (!q?.checked) return search.size;
  const share = q.fit / q.checked;
  return search.size * (share - WRONG_PERSON_COST * (1 - share));
}

/** Best score first; lists LinkedIn couldn't count go last; ties keep their order. */
export function rankSearches<T extends Pick<ProspectSearchDraft, "size" | "quality">>(list: T[]): T[] {
  return list
    .map((s, i) => ({ s, i }))
    .sort((a, b) => listScore(b.s) - listScore(a.s) || a.i - b.i)
    .map(({ s }) => s);
}

/** Over this many people, a list leaves out firms of 1 to 10 staff (Zander, 7 Dec)... */
export const BIG_LIST = 3_000;
/** ...as long as this many are left. */
export const BIG_LIST_KEEPS = 1_000;

/** The same search without firms of 1 to 10 staff; null when it has no such firms, or nothing else. */
export function withoutSmallestFirms(url: string): string | null {
  const band = String.raw`\(id(?:%3A|:)B(?:%2C|,)text(?:%3A|:)1-10(?:%2C|,)selectionType(?:%3A|:)INCLUDED\)`;
  const comma = "(?:%2C|,)";
  const next = url.replace(new RegExp(`${band}${comma}|${comma}${band}`), "");
  return next === url ? null : next;
}

/**
 * Count one search and check 30 of its people against the coach's list boxes,
 * the same check as Ava's launch plans (29 Nov: every list Ava suggests gets
 * checked, in chat too). Runs on the coach's Sales Navigator, or Zander's when
 * BCA asked and the coach has none (a rough count: his 2nd and 3rd, not theirs).
 */
export async function checkSearch(
  coachId: string,
  url: string,
  list: { label: string; why: string },
  opts: { allowBca: boolean }
): Promise<
  | { ok: true; size: number | null; borrowed: boolean; quality: ListQuality | null; throttled: boolean }
  | { ok: false; problem: string }
> {
  let account: { accountId: string; borrowed: boolean };
  try {
    account = await salesNavSearchAccount(coachId, opts);
  } catch (err) {
    return { ok: false, problem: err instanceof Error ? err.message : "LinkedIn isn't connected." };
  }
  const [sample, row] = await Promise.all([searchSample(account.accountId, url), findPracticeKnowledge(coachId).catch(() => null)]);
  const quality = row && sample.people.length ? await judgeList(listBrief(row), list, sample.people).catch(() => null) : null;
  return { ok: true, size: sample.size, borrowed: account.borrowed, quality, throttled: sample.throttled };
}
