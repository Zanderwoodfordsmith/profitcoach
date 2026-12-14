import {
  defaultCompanyKeywords,
  defaultJobTitleKeywords,
} from "@/lib/salesNavigator/baseSearchDefaults";
import {
  buildSalesNavSearchUrl,
  type SalesNavDegree,
} from "@/lib/salesNavigator/buildSalesNavSearchUrl";
import { SALES_NAV_HEADCOUNT_BANDS } from "@/lib/salesNavigator/headcountBands";
import {
  BASE_SEARCH_DEGREES,
  BASE_SEARCH_TEAM_SIZES,
} from "@/lib/salesNavigator/prospectSearch/applyStrategy";

/** Logged-in Sales Navigator home. */
export const SALES_NAV_HOME_URL = "https://www.linkedin.com/sales/home";

function classroomBaseSearchUrl(opts?: {
  degrees?: SalesNavDegree[];
  postedOnLinkedIn?: boolean;
}): string {
  const degrees = opts?.degrees ?? [...BASE_SEARCH_DEGREES];
  const firstDegreeOnly = degrees.length === 1 && degrees[0] === "1";
  return buildSalesNavSearchUrl({
    titleKeywords: defaultJobTitleKeywords(),
    companyKeywords: defaultCompanyKeywords(),
    teamSizes: [...BASE_SEARCH_TEAM_SIZES],
    location: firstDegreeOnly ? null : "United Kingdom",
    degrees,
    postedOnLinkedIn: opts?.postedOnLinkedIn,
  });
}

/** Classroom base search (UK, owners/CEOs, 1–200, 2nd + 3rd). */
export const SALES_NAV_BASE_SEARCH_URL = classroomBaseSearchUrl();

/** Same base search, 1st-degree only — no geography. */
export const SALES_NAV_BASE_SEARCH_1ST_URL = classroomBaseSearchUrl({
  degrees: ["1"],
});

/**
 * A coach's own connections (Zander, 14 Dec): the base search job titles, every
 * company size, nobody left out and no region. LinkedIn never says how big a
 * company is, so the import runs one size at a time and stamps it on.
 */
export function connectionOwnersSearchUrl(teamSizes: string[] = SALES_NAV_HEADCOUNT_BANDS.map((band) => band.label)): string {
  return buildSalesNavSearchUrl({
    titleKeywords: defaultJobTitleKeywords().filter((k) => k.mode === "include"),
    companyKeywords: [],
    teamSizes,
    degrees: ["1"],
  });
}
