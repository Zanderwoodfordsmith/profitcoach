/**
 * Pull filter values from a Sales Navigator people-search URL.
 * Encoding is messy (single/double URI encoding); we decode iteratively.
 */

import type {
  SalesNavDegree,
  SalesNavYearsAtCompanyId,
} from "@/lib/salesNavigator/buildSalesNavSearchUrl";
import { headcountBandForId } from "@/lib/salesNavigator/headcountBands";
import { queryBlobFromSalesNavUrl } from "@/lib/salesNavigator/salesNavUrlRewrite";

const DEGREE_BY_ID: Record<string, SalesNavDegree> = {
  F: "1",
  S: "2",
  O: "3",
};

const YEARS_AT_COMPANY_IDS = new Set<SalesNavYearsAtCompanyId>([
  "1",
  "2",
  "3",
  "4",
  "5",
]);

export type ParsedSalesNavKeyword = {
  term: string;
  mode: "include" | "exclude";
};

export type ParsedSalesNavFilters = {
  titleKeywords: ParsedSalesNavKeyword[];
  companyKeywords: ParsedSalesNavKeyword[];
  teamSizes: string[];
  location: string | null;
  degrees: SalesNavDegree[];
  yearsAtCurrentCompany: SalesNavYearsAtCompanyId[];
  yearsAtCurrentPosition: SalesNavYearsAtCompanyId[];
  /** Top Keywords bar boolean string, if present. */
  keywordsBoolean: string | null;
};

function fullyDecode(raw: string): string {
  let prev = raw;
  for (let i = 0; i < 4; i++) {
    try {
      const next = decodeURIComponent(prev);
      if (next === prev) break;
      prev = next;
    } catch {
      break;
    }
  }
  return prev;
}

function filterSection(blob: string, type: string): string | null {
  const marker = `type:${type},values:List(`;
  const idx = blob.indexOf(marker);
  if (idx === -1) return null;
  const start = idx + marker.length;
  let depth = 1;
  let end = start;
  for (; end < blob.length; end++) {
    const ch = blob[end];
    if (ch === "(") depth += 1;
    if (ch === ")") {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  if (depth !== 0) return null;
  return blob.slice(start, end);
}

function parseKeywordSection(section: string | null): ParsedSalesNavKeyword[] {
  if (!section) return [];
  const out: ParsedSalesNavKeyword[] = [];
  for (const m of section.matchAll(
    /\((?:id:[^,]+,)?text:([^,]+),selectionType:(INCLUDED|EXCLUDED)\)/g
  )) {
    const term = fullyDecode(m[1] ?? "").trim();
    if (!term) continue;
    out.push({
      term,
      mode: m[2] === "EXCLUDED" ? "exclude" : "include",
    });
  }
  return out;
}

/**
 * Team sizes included via COMPANY_HEADCOUNT.
 * Returns a single size when exactly one is selected; otherwise null
 * (don't invent a specific size for multi-select searches).
 */
export function teamSizeFromSalesNavUrl(
  salesNavUrl: string | null | undefined
): string | null {
  const sizes = teamSizesFromSalesNavUrl(salesNavUrl);
  return sizes.length === 1 ? sizes[0]! : null;
}

export function teamSizesFromSalesNavUrl(
  salesNavUrl: string | null | undefined
): string[] {
  if (!salesNavUrl?.trim()) return [];
  const blob = queryBlobFromSalesNavUrl(salesNavUrl);
  const section = filterSection(blob, "COMPANY_HEADCOUNT");
  if (!section) return [];

  const sizes = new Set<string>();
  for (const m of section.matchAll(/id:([A-I])\b/g)) {
    const label = headcountBandForId(m[1]!)?.label;
    if (label) sizes.add(label);
  }
  for (const m of section.matchAll(/text:([^,]+),selectionType:INCLUDED/g)) {
    const raw = fullyDecode(m[1] ?? "").trim();
    if (/self[- ]?employed/i.test(raw)) {
      sizes.add("Self-employed");
      continue;
    }
    if (/^\d+-\d+$/.test(raw) || /^\d+\+$/.test(raw)) {
      sizes.add(raw);
    }
  }
  return [...sizes];
}

/**
 * Keywords that only leave people out, e.g. NOT (agency OR marketing). They
 * can sit beside company-name words (Zander, 23 Nov): a NOT removes people,
 * it doesn't shrink the list to an overlap the way a keyword include does.
 */
export function keywordsOnlyExclude(keywords: string): boolean {
  const rest = keywords
    .replace(/\bNOT\s*\([^()]*\)/g, "")
    .replace(/\bNOT\s+("[^"]*"|[^\s()]+)/g, "")
    .trim();
  return rest === "" && /\bNOT\b/.test(keywords);
}

/** Best-effort parse of a people-search URL into Lead Finder sidebar filters. */
export function parseSalesNavSearchUrl(
  salesNavUrl: string
): ParsedSalesNavFilters {
  const blob = queryBlobFromSalesNavUrl(salesNavUrl);

  const titleKeywords = parseKeywordSection(
    filterSection(blob, "CURRENT_TITLE")
  );
  const companyKeywords = parseKeywordSection(
    filterSection(blob, "CURRENT_COMPANY")
  );

  const regionSection = filterSection(blob, "REGION");
  let location: string | null = null;
  if (regionSection) {
    const m = regionSection.match(/text:([^,]+),selectionType:INCLUDED/);
    if (m?.[1]) location = fullyDecode(m[1]).trim() || null;
  }

  const relSection = filterSection(blob, "RELATIONSHIP");
  const degrees: SalesNavDegree[] = [];
  if (relSection) {
    for (const m of relSection.matchAll(/id:([FSO])\b/g)) {
      const d = DEGREE_BY_ID[m[1]!];
      if (d && !degrees.includes(d)) degrees.push(d);
    }
  }

  const yearsAtCurrentCompany = parseYearsBucketIds(
    blob,
    "YEARS_AT_CURRENT_COMPANY"
  );
  const yearsAtCurrentPosition = parseYearsBucketIds(
    blob,
    "YEARS_AT_CURRENT_POSITION"
  );

  let keywordsBoolean: string | null = null;
  try {
    const u = new URL(salesNavUrl);
    // Inside the query, where Sales Navigator puts them: keywords:<encoded text>.
    const raw = u.searchParams.get("query") ?? "";
    const m = raw.match(/[,(]keywords:((?:%[0-9A-Fa-f]{2}|[^,()])+)/);
    // Older links from this app put them in a separate &keywords= (LinkedIn ignored those).
    const kw = m?.[1] ? fullyDecode(m[1]).trim() : u.searchParams.get("keywords")?.trim();
    keywordsBoolean = kw || null;
  } catch {
    keywordsBoolean = null;
  }

  return {
    titleKeywords,
    companyKeywords,
    teamSizes: teamSizesFromSalesNavUrl(salesNavUrl),
    location,
    degrees,
    yearsAtCurrentCompany,
    yearsAtCurrentPosition,
    keywordsBoolean,
  };
}

function parseYearsBucketIds(
  blob: string,
  type: "YEARS_AT_CURRENT_COMPANY" | "YEARS_AT_CURRENT_POSITION"
): SalesNavYearsAtCompanyId[] {
  const section = filterSection(blob, type);
  const out: SalesNavYearsAtCompanyId[] = [];
  if (!section) return out;
  for (const m of section.matchAll(/id:([1-5])\b/g)) {
    const id = m[1] as SalesNavYearsAtCompanyId;
    if (YEARS_AT_COMPANY_IDS.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** A search of the LinkedIn account's own connections and nobody else. */
export function isFirstDegreeOnly(salesNavUrl: string | null | undefined): boolean {
  const degrees = salesNavUrl ? parseSalesNavSearchUrl(salesNavUrl).degrees : [];
  return degrees.length === 1 && degrees[0] === "1";
}
