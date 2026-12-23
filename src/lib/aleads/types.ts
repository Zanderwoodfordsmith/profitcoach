/** Find Leads types shared by the page and the API. Safe for the browser. */

/**
 * Find Leads is admin-only until Zander releases it ("release Find Leads"):
 * set this to true and the Add people tile, the page and the API open to coaches.
 */
export const FIND_LEADS_FOR_COACHES = false;

/** verified: safe to send. catch_all: the company accepts any address, so it can't be proven. */
export type EmailStatus = "verified" | "catch_all" | "unsure" | "not_found";

export type FoundPerson = {
  id: string;
  name: string;
  title: string | null;
  company: string | null;
  website: string | null;
  linkedinUrl: string | null;
  location: string | null;
  teamSize: string | null;
  industry: string | null;
  phoneAvailable: boolean;
  /** Only once this coach has asked for it. */
  email: string | null;
  emailStatus: EmailStatus | null;
  phone: string | null;
  /** null = not asked, "found" or "not_found". */
  phoneStatus: "found" | "not_found" | null;
  /** Already on one of the coach's Contacts lists. */
  inContacts: boolean;
};

export type FindLeadsSearchResponse = {
  people: FoundPerson[];
  total: number;
  /** How many of the total A-Leads lets us page through. */
  viewable: number;
  page: number;
  pageSize: number;
};

export type EmailLookupResult = {
  id: string;
  email: string | null;
  emailStatus: EmailStatus | null;
  /** Set when this person wasn't looked up this time. */
  skipped?: "limit" | "busy";
};

export type FindLeadsMode = "people" | "companies";

export type FoundCompany = {
  id: string;
  name: string;
  website: string | null;
  domain: string | null;
  linkedinUrl: string | null;
  industry: string | null;
  teamSize: string | null;
  headcount: number | null;
  hq: string | null;
  keywords: string[];
};

export type FindLeadsCompanyResponse = {
  companies: FoundCompany[];
  total: number;
  /** How many of the total A-Leads lets one search page through (0 = no limit known). */
  viewable: number;
  page: number;
  pageSize: number;
  /** Set when these are companies like another one. */
  similarTo?: string | null;
};
