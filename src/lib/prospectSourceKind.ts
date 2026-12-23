import { trafficLabel } from "@/lib/trafficSource";
export type ProspectSourceKind =
  | "boss_score"
  | "boss_pro"
  | "sales_navigator"
  | "linkedin"
  | "bca"
  | "manual";

/** Stored on `contacts.prospect_source`. */
export type ProspectSourceValue = ProspectSourceKind | "ghl" | "linkedin_campaign";

/** Campaign / list imports that belong on Pool, not the Prospects board. */
export const POOL_IMPORT_SOURCES = new Set([
  "google_maps",
  "google_search",
  "a_leads",
  "sales_nav",
  "sales_nav_csv",
  "sales_navigator",
  "lead_finder",
  "connections",
  "search",
  "campaign_import",
  "linkedin_campaign",
]);

/** Inbound people who belong on Prospects even while still stored as Pool. */
export const INBOUND_PROSPECT_SOURCES = new Set([
  "manual",
  "booking",
  "boss_score",
  "boss_pro",
  "ghl",
  "lead_capture",
  "bca",
  "linkedin",
]);

export function isPoolImportSource(
  source: string | null | undefined
): boolean {
  const trimmed = source?.trim().toLowerCase() ?? "";
  return trimmed.length > 0 && POOL_IMPORT_SOURCES.has(trimmed);
}

export function isInboundProspectSource(
  source: string | null | undefined,
  funnel?: string | null
): boolean {
  const trimmed = source?.trim().toLowerCase() ?? "";
  if (trimmed && INBOUND_PROSPECT_SOURCES.has(trimmed)) return true;
  const funnelValue = funnel?.trim();
  return funnelValue === "boss_scorecard" || funnelValue === "diagnostic_50";
}

export function prospectSourceForAssessmentType(
  type: "boss_scorecard" | "diagnostic_50"
): "boss_score" | "boss_pro" {
  return type === "boss_scorecard" ? "boss_score" : "boss_pro";
}

export const PROSPECT_SOURCE_CHART_STACK_ORDER: ProspectSourceKind[] = [
  "manual",
  "bca",
  "linkedin",
  "sales_navigator",
  "boss_score",
  "boss_pro",
];

export const PROSPECT_SOURCE_ACCENT: Record<ProspectSourceKind, string> = {
  boss_score: "#10b981",
  boss_pro: "#8b5cf6",
  sales_navigator: "#0284c7",
  linkedin: "#0ea5e9",
  bca: "#64748b",
  manual: "#94a3b8",
};

export function prospectSourceKindLabel(kind: ProspectSourceKind): string {
  switch (kind) {
    case "boss_score":
      return "BOSS Score";
    case "boss_pro":
      return "BOSS Pro";
    case "sales_navigator":
      return "Sales Navigator";
    case "linkedin":
      return "LinkedIn";
    case "bca":
      return "BCA";
    case "manual":
      return "Manual";
  }
}

export function prospectSourceKindChartClass(kind: ProspectSourceKind): string {
  switch (kind) {
    case "boss_score":
      return "bg-emerald-500";
    case "boss_pro":
      return "bg-violet-500";
    case "sales_navigator":
      return "bg-sky-600";
    case "linkedin":
      return "bg-sky-500";
    case "bca":
      return "bg-slate-500";
    case "manual":
      return "bg-slate-400";
  }
}

const SOURCE_VALUE_LABELS: Record<ProspectSourceValue, string> = {
  sales_navigator: "Sales Navigator",
  linkedin: "LinkedIn",
  linkedin_campaign: "Campaign",
  manual: "Manual",
  boss_score: "BOSS Score",
  boss_pro: "BOSS Pro",
  bca: "BCA",
  ghl: "GoHighLevel",
};

function sourceValueToKind(value: string): ProspectSourceKind | null {
  if (value === "ghl") return "manual";
  if (value === "linkedin_campaign") return "linkedin";
  if (value in SOURCE_VALUE_LABELS) {
    return value as ProspectSourceKind;
  }
  return null;
}

export function prospectSourceLabel(
  source: string | null | undefined
): string | null {
  const trimmed = source?.trim();
  if (!trimmed) return null;
  return SOURCE_VALUE_LABELS[trimmed as ProspectSourceValue] ?? trimmed;
}

export function resolveProspectSourceKind(prospect: {
  prospect_source?: string | null;
  prospect_funnel?: string | null;
  linkedin_url?: string | null;
}): ProspectSourceKind {
  const explicit = prospect.prospect_source?.trim();
  if (explicit) {
    const kind = sourceValueToKind(explicit);
    if (kind) return kind;
  }

  const funnel = prospect.prospect_funnel?.trim();
  if (funnel === "boss_scorecard") return "boss_score";
  if (funnel === "diagnostic_50") return "boss_pro";
  if (prospect.linkedin_url?.trim()) return "linkedin";
  return "manual";
}

/**
 * Coach-facing label: explicit source when set, otherwise inferred kind, plus
 * the tagged link they came in on ("BOSS Score · via LinkedIn").
 */
export function resolveProspectSourceLabel(prospect: {
  prospect_source?: string | null;
  prospect_funnel?: string | null;
  linkedin_url?: string | null;
  traffic_source?: string | null;
}): string {
  const label = prospectSourceLabel(prospect.prospect_source) ?? prospectSourceKindLabel(resolveProspectSourceKind(prospect));
  const via = trafficLabel(prospect.traffic_source);
  return via ? `${label} · via ${via}` : label;
}

export function emptyProspectSourceTotals(): Record<
  ProspectSourceKind,
  { count: number }
> {
  return {
    manual: { count: 0 },
    bca: { count: 0 },
    linkedin: { count: 0 },
    sales_navigator: { count: 0 },
    boss_score: { count: 0 },
    boss_pro: { count: 0 },
  };
}
