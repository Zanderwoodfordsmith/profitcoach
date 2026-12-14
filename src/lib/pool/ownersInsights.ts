import type { Located } from "@/lib/geo/locatePlace";

/**
 * Counts behind the Connected owners dashboard: where they are, what they do,
 * how big, how long connected, and who is active. Anything we don't hold is
 * counted as not known, never guessed.
 */

export type InsightPerson = {
  id: string;
  name: string;
  detail: string | null;
  url: string | null;
  note: string | null;
  /** Their chats that are waiting for a reply, so they can be dismissed. */
  chats?: string[];
};

/** A count and who is in it: `at` is their places in the list of ids that was asked about. */
export type InsightGroup = { label: string; count: number; at: number[] };

export type OwnersInsights = {
  total: number;
  uk: { total: number; counties: InsightGroup[]; noCounty: InsightGroup };
  us: { total: number; states: InsightGroup[]; noState: InsightGroup };
  /** Every country but the UK. */
  abroad: { total: number; countries: InsightGroup[] };
  placeUnknown: InsightGroup;
  sizes: InsightGroup[];
  sizeUnknown: InsightGroup;
  types: InsightGroup[];
  typeUnknown: InsightGroup;
  ages: InsightGroup[];
  ageUnknown: InsightGroup;
  /** Connected for five years or more. */
  fiveYears: number;
  /** Had recent posts when LinkedIn was last read for them; the note is that date. */
  posted: { count: number; people: InsightPerson[] };
  engaged: { count: number; people: InsightPerson[] };
  waiting: { count: number; people: InsightPerson[] };
};

export type InsightRow = {
  /** Their place in the list of ids that was asked about. */
  index: number;
  person: InsightPerson;
  place: Located;
  teamSize: string | null;
  industry: string | null;
  connectedAt: string | null;
  /** Recent posts when LinkedIn was last read for this person. */
  posts: number;
  postsCheckedAt: string | null;
  /** "Commented on your post" or "Liked your post", when they have. */
  engaged: string | null;
  engagedAt: string | null;
  /** When they wrote, if theirs is the last message. */
  waitingSince: string | null;
};

export const SIZE_LABELS = ["Self-employed", "1 to 10", "11 to 50", "51 to 200", "Over 200"] as const;

export function sizeLabel(teamSize: string | null): (typeof SIZE_LABELS)[number] | null {
  if (/self.?employed/i.test(teamSize ?? "")) return "Self-employed";
  const n = Number((teamSize ?? "").replace(/,/g, "").match(/\d+/)?.[0] ?? NaN);
  if (!Number.isFinite(n)) return null;
  return n <= 10 ? "1 to 10" : n <= 50 ? "11 to 50" : n <= 200 ? "51 to 200" : "Over 200";
}

/** LinkedIn has a few hundred industries. First match wins, so the sharper ones come first. */
const TYPES: [label: string, match: RegExp][] = [
  ["Software and IT", /\bit (services|system)|software|information (tech|serv)|technology, info|telecom|data infra|artificial|computer|internet|intelligence plat|social network|mobile gaming/i],
  ["Coaching and consulting", /coaching|consulting|outsourc|e-?learning|professional services/i],
  ["Engineering and manufacturing", /renewab|solar|manufact|machinery|industrial|fabricat|engineering services|mechanical|energy|utilities|environmental|oil and|plastics|paper|chemical|packag|mining|semicond/i],
  ["Construction and trades", /construct|specialty trade|building|civil eng|architecture|facilities|hvac|fire prot|interior|electrician|plumb|roof/i],
  ["Property", /real estate|property/i],
  ["Transport and vehicles", /transport|logist|maritime|freight|motor|automotive|truck|aviation|airline/i],
  ["Marketing and design", /advertis|marketing|public relations|media|design|photograph|movies|publish|printing|market research|business content/i],
  ["Recruitment and HR", /staffing|human resources|executive search|recruit/i],
  ["Finance and legal", /financ|insur|account|law prac|legal|capital mark|investment|venture|holding comp|banking/i],
  ["Charity and education", /non-?profit|educat|civic|community|government|child day|public safety|international trade|schools?\b/i],
  ["Health and care", /health|wellness|hospital|medical|nursing|care serv|pharma|cosmetic|individual and fam|personal care|veterinar/i],
  ["Security", /security/i],
  ["Shops, food and leisure", /retail|wholesale|food|beverage|restaurant|travel|event|hospitality|entertain|recreat|sport|leisure|musician|consumer|pet serv|performing|furniture|apparel|animal|textile/i],
];

export function businessType(industry: string | null): string | null {
  if (!industry?.trim()) return null;
  return TYPES.find(([, match]) => match.test(industry))?.[0] ?? "Other";
}

const YEAR = 365.25;
const AGES: [label: string, days: number][] = [
  ["Under 3 months", YEAR / 4],
  ["3 to 6 months", YEAR / 2],
  ["6 to 12 months", YEAR],
  ["1 to 2 years", 2 * YEAR],
  ["2 to 3 years", 3 * YEAR],
  ["3 to 5 years", 5 * YEAR],
  ["5 to 8 years", 8 * YEAR],
  ["Over 8 years", Infinity],
];

class Tally {
  private groups = new Map<string, number[]>();
  add(label: string, index: number) {
    const group = this.groups.get(label);
    if (group) group.push(index);
    else this.groups.set(label, [index]);
  }
  one(label: string): InsightGroup {
    const at = (this.groups.get(label) ?? []).sort((a, b) => a - b);
    return { label, count: at.length, at };
  }
  /** Most people first. */
  ranked(): InsightGroup[] {
    return [...this.groups.keys()].map((label) => this.one(label)).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }
}

const UNKNOWN = "Not known";

export function ownersInsights(rows: InsightRow[], now = Date.now()): OwnersInsights {
  const counties = new Tally();
  const states = new Tally();
  const countries = new Tally();
  const sizes = new Tally();
  const types = new Tally();
  const ages = new Tally();
  const gaps = new Tally();
  let uk = 0;
  let us = 0;
  let abroad = 0;
  let fiveYears = 0;

  for (const row of rows) {
    const { place, index } = row;
    if (place.kind === "uk") {
      uk += 1;
      if (place.county) counties.add(place.county, index);
      else gaps.add("UK, county not given", index);
    } else if (place.kind === "abroad") {
      abroad += 1;
      countries.add(place.country ?? "Somewhere else", index);
      if (place.country === "United States") {
        us += 1;
        if (place.state) states.add(place.state, index);
        else gaps.add("USA, state not given", index);
      }
    } else gaps.add("place", index);

    const size = sizeLabel(row.teamSize);
    if (size) sizes.add(size, index);
    else gaps.add("size", index);

    const type = businessType(row.industry);
    if (type) types.add(type, index);
    else gaps.add("type", index);

    const since = row.connectedAt ? Date.parse(row.connectedAt) : NaN;
    if (Number.isNaN(since)) gaps.add("age", index);
    else {
      const days = (now - since) / 86_400_000;
      ages.add(AGES.find(([, max]) => days < max)![0], index);
      if (days >= 5 * YEAR) fiveYears += 1;
    }
  }

  const unknown = (gap: string) => ({ ...gaps.one(gap), label: UNKNOWN });
  const byDate = (pick: (r: InsightRow) => string | null) => (a: InsightRow, b: InsightRow) => (pick(b) ?? "").localeCompare(pick(a) ?? "");
  const day = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }) : null;
  const people = (list: InsightRow[], note: (r: InsightRow) => string | null) => ({
    count: list.length,
    people: list.map((r) => ({ ...r.person, note: note(r) })),
  });

  return {
    total: rows.length,
    uk: { total: uk, counties: counties.ranked(), noCounty: gaps.one("UK, county not given") },
    us: { total: us, states: states.ranked(), noState: gaps.one("USA, state not given") },
    abroad: { total: abroad, countries: countries.ranked() },
    placeUnknown: unknown("place"),
    sizes: SIZE_LABELS.map((label) => sizes.one(label)),
    sizeUnknown: unknown("size"),
    types: types.ranked().sort((a, b) => Number(a.label === "Other") - Number(b.label === "Other")),
    typeUnknown: unknown("type"),
    ages: AGES.map(([label]) => ages.one(label)),
    ageUnknown: unknown("age"),
    fiveYears,
    posted: people(rows.filter((r) => r.posts > 0).sort(byDate((r) => r.postsCheckedAt)), (r) => day(r.postsCheckedAt)),
    engaged: people(rows.filter((r) => r.engaged).sort(byDate((r) => r.engagedAt)), (r) => r.engaged),
    waiting: people(rows.filter((r) => r.waitingSince).sort(byDate((r) => r.waitingSince)), (r) => day(r.waitingSince)),
  };
}
