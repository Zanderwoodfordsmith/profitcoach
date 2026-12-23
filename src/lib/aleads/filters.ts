/**
 * Find Leads search filters: what the coach sets on the page, and how they
 * become A-Leads `advanced_filters`. Safe for the browser.
 */

import {
  BASE_SEARCH_TITLE_EXCLUDES,
  BASE_SEARCH_TITLE_INCLUDES,
} from "@/lib/salesNavigator/baseSearchDefaults";

export type TitleMatch = "contains" | "exact" | "similar";

export type KeywordScope = "name" | "description";
export const KEYWORD_SCOPES: Array<{ value: KeywordScope; label: string }> = [
  { value: "name", label: "Company name" },
  { value: "description", label: "Description" },
];

export type FindLeadsFilters = {
  // The person
  /** Look someone up by name. */
  name: string;
  titles: string[];
  excludeTitles: string[];
  titleMatch: TitleMatch;
  /** A-Leads management levels (see SENIORITY_LEVELS). */
  seniority: string[];
  locations: string[];
  /** Words in their LinkedIn summary, e.g. "family business". */
  profileWords: string[];
  excludeProfileWords: string[];
  /** In their current job at least this long. */
  minYearsInRole: number | null;
  /** Leave out people with no current job (A-Leads' app does this by default). */
  currentOnly: boolean;
  // Their company
  /** A-Leads company size codes (see TEAM_SIZES). */
  sizes: number[];
  /** Pounds; sent to A-Leads in dollars. */
  revenueMin: number | null;
  revenueMax: number | null;
  industries: string[];
  excludeIndustries: string[];
  /** Words in what the company does, e.g. "plumbing". */
  keywords: string[];
  /** Where else company words are looked for, besides A-Leads' own tags. */
  keywordScope: KeywordScope[];
  excludeKeywords: string[];
  /** A-Leads company types (see COMPANY_TYPES). */
  companyTypes: string[];
  /** Where the company's head office is. */
  hqLocations: string[];
  /** Job ads the company has up, e.g. "operations manager". */
  hiringFor: string[];
  companies: string[];
  excludeCompanies: string[];
  websites: string[];
  /** Bombora intent topics (from INTENT_TOPICS) and how strong. */
  intentTopics: string[];
  intentScores: string[];
};

/**
 * BCA's intent topics. A-Leads only searches the topics saved on our account
 * (A-Leads → Advanced Search → Buying Intent → Edit; the plan caps how many and
 * they change once a day), so this list must match what is saved there.
 */
export const INTENT_TOPICS: string[] = [];

export const INTENT_SCORES: Array<{ value: string; label: string }> = [
  { value: "Very High", label: "Very high" },
  { value: "High", label: "High" },
  { value: "Medium", label: "Medium" },
  { value: "Low", label: "Early research" },
];

/** Team sizes as A-Leads codes them. 1,001+ covers its three biggest bands. */
export const TEAM_SIZES: Array<{ label: string; codes: number[] }> = [
  { label: "Just them", codes: [1] },
  { label: "2–10", codes: [2] },
  { label: "11–50", codes: [3] },
  { label: "51–200", codes: [4] },
  { label: "201–500", codes: [5] },
  { label: "501–1,000", codes: [6] },
  { label: "1,000+", codes: [7, 8, 9] },
];

/** A-Leads' levels, most useful for owner-led firms first. */
export const SENIORITY_LEVELS: Array<{ value: string; label: string }> = [
  { value: "Owner", label: "Owner" },
  { value: "Founder", label: "Founder" },
  { value: "C-Level", label: "C-level" },
  { value: "Partner", label: "Partner" },
  { value: "President/Vice President", label: "President or VP" },
  { value: "Director", label: "Director" },
  { value: "Head", label: "Head of" },
  { value: "Manager", label: "Manager" },
  { value: "Senior", label: "Senior" },
  { value: "Specialist", label: "Specialist" },
  { value: "Intern", label: "Intern" },
];

export const COMPANY_TYPES: Array<{ value: string; label: string }> = [
  { value: "Privately Held", label: "Private" },
  { value: "Partnership", label: "Partnership" },
  { value: "Self-Owned", label: "Self-owned" },
  { value: "Self-Employed", label: "Self-employed" },
  { value: "Public Company", label: "Public" },
  { value: "Nonprofit", label: "Charity" },
  { value: "Educational", label: "Education" },
  { value: "Government Agency", label: "Government" },
];

/** A-Leads holds revenue in US dollars. Rough rate, Dec 2026. */
export const GBP_TO_USD = 1.27;

/** Revenue steps in pounds for the From and To boxes. */
export const REVENUE_STEPS = [
  250_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, 20_000_000, 50_000_000, 100_000_000,
];

export const YEARS_IN_ROLE_STEPS = [1, 2, 3, 5, 10];

export const TITLE_MATCHES: Array<{ value: TitleMatch; label: string; hint: string }> = [
  { value: "similar", label: "Similar", hint: "Also finds titles that mean the same, like MD for Managing Director." },
  { value: "contains", label: "Contains", hint: "\"Director\" finds Sales Director too." },
  { value: "exact", label: "Exact", hint: "Only that title, word for word." },
];

/** BCA's base search: UK owners and MDs of firms with 2 to 200 staff. */
export function defaultFindLeadsFilters(): FindLeadsFilters {
  return {
    name: "",
    titles: [...BASE_SEARCH_TITLE_INCLUDES],
    excludeTitles: [...BASE_SEARCH_TITLE_EXCLUDES],
    // Closest to Sales Navigator's counts (Zander, 21 Dec: 227k vs 210k there).
    titleMatch: "similar",
    seniority: [],
    locations: ["United Kingdom"],
    profileWords: [],
    excludeProfileWords: [],
    minYearsInRole: null,
    currentOnly: true,
    sizes: [2, 3, 4],
    revenueMin: null,
    revenueMax: null,
    industries: [],
    excludeIndustries: [],
    keywords: [],
    keywordScope: ["name", "description"],
    // Recruitment agencies swamp owner searches (live test, 21 Dec).
    excludeKeywords: ["executive search", "recruiting", "recruitment", "staffing"],
    companyTypes: [],
    hqLocations: [],
    hiringFor: [],
    companies: [],
    excludeCompanies: [],
    websites: [],
    intentTopics: [],
    intentScores: [],
  };
}

function cleanList(value: unknown, max = 40): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const text = item.trim().slice(0, 120);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

function pick(list: string[], allowed: Array<{ value: string }>): string[] {
  const ok = new Set(allowed.map((a) => a.value));
  return list.filter((v) => ok.has(v));
}

function money(value: unknown): number | null {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 1e12 ? n : null;
}

/** "www.Acme.co.uk/about" → "acme.co.uk". */
export function cleanWebsite(raw: string): string | null {
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#\s]/)[0];
  return host && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

/** Trust nothing from the browser: trim, dedupe, cap, and sort for a stable cache key. */
export function normalizeFindLeadsFilters(raw: unknown): FindLeadsFilters {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const sizes = Array.isArray(o.sizes)
    ? [...new Set(o.sizes.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 9))]
    : [];
  const sorted = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b));
  const years = Number(o.minYearsInRole);
  let revenueMin = money(o.revenueMin);
  let revenueMax = money(o.revenueMax);
  if (revenueMin && revenueMax && revenueMin > revenueMax) [revenueMin, revenueMax] = [revenueMax, revenueMin];
  const websites = cleanList(o.websites, 500)
    .map(cleanWebsite)
    .filter((w): w is string => Boolean(w));
  const intentAllowed = INTENT_TOPICS.map((value) => ({ value }));
  return {
    name: typeof o.name === "string" ? o.name.trim().slice(0, 80) : "",
    titles: sorted(cleanList(o.titles)),
    excludeTitles: sorted(cleanList(o.excludeTitles)),
    titleMatch: o.titleMatch === "exact" || o.titleMatch === "contains" ? o.titleMatch : "similar",
    seniority: sorted(pick(cleanList(o.seniority, 20), SENIORITY_LEVELS)),
    locations: sorted(cleanList(o.locations, 10)),
    profileWords: sorted(cleanList(o.profileWords, 20)),
    excludeProfileWords: sorted(cleanList(o.excludeProfileWords, 20)),
    minYearsInRole: Number.isInteger(years) && years > 0 && years <= 40 ? years : null,
    currentOnly: o.currentOnly !== false,
    sizes: sizes.sort((a, b) => a - b),
    revenueMin,
    revenueMax,
    industries: sorted(cleanList(o.industries, 30)),
    excludeIndustries: sorted(cleanList(o.excludeIndustries, 30)),
    keywords: sorted(cleanList(o.keywords, 20)),
    keywordScope: Array.isArray(o.keywordScope)
      ? KEYWORD_SCOPES.map((s) => s.value).filter((v) => (o.keywordScope as unknown[]).includes(v))
      : ["name", "description"],
    excludeKeywords: sorted(cleanList(o.excludeKeywords, 20)),
    companyTypes: sorted(pick(cleanList(o.companyTypes, 10), COMPANY_TYPES)),
    hqLocations: sorted(cleanList(o.hqLocations, 10)),
    hiringFor: sorted(cleanList(o.hiringFor, 20)),
    companies: sorted(cleanList(o.companies, 100)),
    excludeCompanies: sorted(cleanList(o.excludeCompanies, 100)),
    websites: sorted([...new Set(websites)]),
    intentTopics: sorted(pick(cleanList(o.intentTopics, 20), intentAllowed)),
    intentScores: sorted(pick(cleanList(o.intentScores, 4), INTENT_SCORES)),
  };
}

/** Something narrower than a place and a size, so the search isn't everyone. */
export function hasAnyFilter(filters: FindLeadsFilters): boolean {
  return (
    filters.name.length > 1 ||
    filters.titles.length > 0 ||
    filters.seniority.length > 0 ||
    filters.profileWords.length > 0 ||
    filters.industries.length > 0 ||
    filters.keywords.length > 0 ||
    filters.hiringFor.length > 0 ||
    filters.companies.length > 0 ||
    filters.websites.length > 0 ||
    filters.intentTopics.length > 0 ||
    filters.revenueMin !== null
  );
}

export function toAdvancedFilters(filters: FindLeadsFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const put = (key: string, list: string[]) => {
    if (list.length) out[key] = list;
  };
  if (filters.name) out.member_full_name = filters.name;
  if (filters.titles.length) {
    out.job_title = filters.titles;
    out.job_title_match_mode = filters.titleMatch === "similar" ? "smart" : filters.titleMatch;
    if (filters.titleMatch === "similar") out.job_title_smart_mode = "normal";
  }
  put("excluded_job_title", filters.excludeTitles);
  put("member_management_level", filters.seniority);
  put("member_location_raw_address", filters.locations);
  put("member_description", filters.profileWords);
  put("excluded_member_description", filters.excludeProfileWords);
  if (filters.minYearsInRole) out.min_job_duration_months = filters.minYearsInRole * 12;
  // Not in A-Leads' API docs; their own app sends these. Checked in the live test.
  if (filters.currentOnly) out.is_working = true;
  if (filters.sizes.length) out.mapped_company_size = filters.sizes;
  if (filters.revenueMin) out.min_revenue_annual = Math.round(filters.revenueMin * GBP_TO_USD);
  if (filters.revenueMax) out.max_revenue_annual = Math.round(filters.revenueMax * GBP_TO_USD);
  put("experimental_industries", filters.industries);
  put("excluded_experimental_industries", filters.excludeIndustries);
  put("categories_and_keywords", filters.keywords);
  if (filters.keywords.length) {
    out.company_keyword_include_name = filters.keywordScope.includes("name");
    out.company_keyword_include_desc = filters.keywordScope.includes("description");
  }
  put("excluded_categories_and_keywords", filters.excludeKeywords);
  // A word to leave out is left out wherever it appears.
  if (filters.excludeKeywords.length) {
    out.excluded_company_keyword_include_name = true;
    out.excluded_company_keyword_include_desc = true;
  }
  put("company_type", filters.companyTypes);
  put("hq_location", filters.hqLocations);
  put("job_posting_title", filters.hiringFor);
  put("organizations", filters.companies);
  put("excluded_organizations", filters.excludeCompanies);
  if (filters.websites.length) out.bulk_domains = filters.websites.join(", ");
  put("bombora_topic", filters.intentTopics);
  if (filters.intentTopics.length) put("bombora_composite_score", filters.intentScores);
  return out;
}

/** Company search: anything about the company itself, so the list isn't every firm. */
export function hasAnyCompanyFilter(filters: FindLeadsFilters): boolean {
  return (
    filters.industries.length > 0 ||
    filters.keywords.length > 0 ||
    filters.companyTypes.length > 0 ||
    filters.hiringFor.length > 0 ||
    filters.companies.length > 0 ||
    filters.websites.length > 0 ||
    filters.intentTopics.length > 0 ||
    filters.revenueMin !== null
  );
}

/** Company Search takes only company filters; "where" is where the company is based. */
export function toCompanyFilters(filters: FindLeadsFilters): Record<string, unknown> {
  const people = toAdvancedFilters(filters);
  const out: Record<string, unknown> = {};
  const keep = [
    "mapped_company_size",
    "min_revenue_annual",
    "max_revenue_annual",
    "experimental_industries",
    "excluded_experimental_industries",
    "categories_and_keywords",
    "company_keyword_include_name",
    "company_keyword_include_desc",
    "excluded_categories_and_keywords",
    "excluded_company_keyword_include_name",
    "excluded_company_keyword_include_desc",
    "company_type",
    "job_posting_title",
    "organizations",
    "excluded_organizations",
    "bulk_domains",
    "bombora_topic",
    "bombora_composite_score",
  ];
  for (const key of keep) if (people[key] !== undefined) out[key] = people[key];
  const where = [...new Set([...filters.locations, ...filters.hqLocations])];
  if (where.length) out.hq_location = where;
  return out;
}

export function formatPounds(n: number): string {
  if (n >= 1_000_000) return `£${n / 1_000_000}M`;
  return `£${Math.round(n / 1000)}k`;
}

/** Industries A-Leads knows (from their filter values file, Dec 2026). */
export const ALEADS_INDUSTRIES = [
  "Accounting",
  "Agriculture",
  "Airlines/aviation",
  "Alternative dispute resolution",
  "Alternative medicine",
  "Animation",
  "Apparel & fashion",
  "Architecture & planning",
  "Arts & crafts",
  "Automotive",
  "Aviation & aerospace",
  "Banking",
  "Biotechnology",
  "Broadcast media",
  "Building materials",
  "Business supplies & equipment",
  "Capital markets",
  "Chemicals",
  "Civic & social organization",
  "Civil engineering",
  "Commercial real estate",
  "Computer & network security",
  "Computer games",
  "Computer hardware",
  "Computer networking",
  "Computer software",
  "Construction",
  "Consumer electronics",
  "Consumer goods",
  "Consumer services",
  "Cosmetics",
  "Dairy",
  "Defense & space",
  "Design",
  "E-learning",
  "Education management",
  "Electrical/electronic manufacturing",
  "Entertainment",
  "Environmental services",
  "Events services",
  "Executive office",
  "Facilities services",
  "Farming",
  "Financial services",
  "Fine art",
  "Fishery",
  "Food & beverages",
  "Food production",
  "Fund-raising",
  "Furniture",
  "Gambling & casinos",
  "Glass, ceramics & concrete",
  "Government administration",
  "Government relations",
  "Graphic design",
  "Health, wellness & fitness",
  "Higher education",
  "Hospital & health care",
  "Hospitality",
  "Human resources",
  "Import & export",
  "Individual & family services",
  "Industrial automation",
  "Information services",
  "Information technology & services",
  "Insurance",
  "International affairs",
  "International trade & development",
  "Internet",
  "Investment banking",
  "Investment management",
  "Judiciary",
  "Law enforcement",
  "Law practice",
  "Legal services",
  "Legislative office",
  "Leisure, travel & tourism",
  "Libraries",
  "Logistics & supply chain",
  "Luxury goods & jewelry",
  "Machinery",
  "Management consulting",
  "Maritime",
  "Market research",
  "Marketing & advertising",
  "Mechanical or industrial engineering",
  "Media production",
  "Medical devices",
  "Medical practice",
  "Mental health care",
  "Military",
  "Mining & metals",
  "Motion pictures & film",
  "Museums & institutions",
  "Music",
  "Nanotechnology",
  "Newspapers",
  "Nonprofit organization management",
  "Oil & energy",
  "Online media",
  "Outsourcing/offshoring",
  "Package/freight delivery",
  "Packaging & containers",
  "Paper & forest products",
  "Performing arts",
  "Pharmaceuticals",
  "Philanthropy",
  "Photography",
  "Plastics",
  "Political organization",
  "Primary/secondary education",
  "Printing",
  "Professional training & coaching",
  "Program development",
  "Public policy",
  "Public relations & communications",
  "Public safety",
  "Publishing",
  "Railroad manufacture",
  "Ranching",
  "Real estate",
  "Recreational facilities & services",
  "Religious institutions",
  "Renewables & environment",
  "Research",
  "Restaurants",
  "Retail",
  "Security & investigations",
  "Semiconductors",
  "Shipbuilding",
  "Sporting goods",
  "Sports",
  "Staffing & recruiting",
  "Supermarkets",
  "Telecommunications",
  "Textiles",
  "Think tanks",
  "Tobacco",
  "Translation & localization",
  "Transportation/trucking/railroad",
  "Utilities",
  "Venture capital & private equity",
  "Veterinary",
  "Warehousing",
  "Wholesale",
  "Wine & spirits",
  "Wireless",
  "Writing & editing",
];
