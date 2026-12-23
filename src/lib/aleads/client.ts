/**
 * A-Leads API (https://docs.a-leads.co/reference). Server only.
 *
 * Credits (BCA plan: 300,000 a month): a search page with results costs 1,
 * an email found costs 1 (none when nothing is found), a phone costs 15.
 * The key is limited to 200 calls a minute, 600 an hour and 6,000 a day.
 *
 * Find Email with a `document_id` from a search stores the email on our
 * A-Leads account, so asking again for the same person is free.
 */

const GATEWAY = "https://api.a-leads.co/gateway/v1";
const BASE_URL = `${GATEWAY}/search`;
const TIMEOUT_MS = 30_000;

export class AleadsError extends Error {
  constructor(
    message: string,
    readonly kind: "no_key" | "busy" | "out_of_credits" | "bad_request" | "failed",
    readonly status?: number
  ) {
    super(message);
    this.name = "AleadsError";
  }
}

export function aleadsConfigured(): boolean {
  return Boolean(process.env.ALEADS_API_KEY?.trim());
}

async function aleadsPost<T>(path: string, body: unknown, base = BASE_URL): Promise<T> {
  const key = process.env.ALEADS_API_KEY?.trim();
  if (!key) throw new AleadsError("A-Leads isn't connected yet.", "no_key");

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw new AleadsError(
      e instanceof Error && e.name === "TimeoutError"
        ? "A-Leads took too long to answer."
        : "Couldn't reach A-Leads.",
      "failed"
    );
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const detail = describeError(json) || text.slice(0, 200) || `HTTP ${res.status}`;
    if (res.status === 429) {
      throw new AleadsError("A-Leads is busy. Try again in a few minutes.", "busy", 429);
    }
    if (res.status === 402 || /credit/i.test(detail)) {
      throw new AleadsError("BCA's A-Leads credits have run out for now.", "out_of_credits", res.status);
    }
    if (res.status === 400) {
      throw new AleadsError(`A-Leads didn't accept the search: ${detail}`, "bad_request", 400);
    }
    throw new AleadsError(`A-Leads error: ${detail}`, "failed", res.status);
  }
  return json as T;
}

function describeError(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const o = json as Record<string, unknown>;
  const msg = o.message;
  if (typeof msg === "string") return msg;
  if (msg && typeof msg === "object") {
    const d = (msg as Record<string, unknown>).description;
    if (typeof d === "string") return d;
  }
  if (typeof o.error === "string") return o.error;
  return "";
}

/** One person row from Advanced Search, as A-Leads sends it. */
export type AleadsPersonRow = {
  document_id?: string;
  member_id?: number;
  member_full_name?: string;
  member_name_first?: string;
  member_name_last?: string;
  job_title?: string;
  member_linkedin_url?: string;
  member_linkedin_username?: string;
  member_location_raw_address?: string;
  member_location_country?: string;
  member_connections_count?: number;
  phone_number_available?: boolean;
  company_id?: number;
  company_name?: string;
  domain?: string;
  website?: string;
  company_linkedin_url?: string;
  size_range?: string;
  /** Staff count; people search sends this, not size_range. */
  company_headcount?: number;
  hq_full_address?: string;
  categories_and_keywords?: string[];
  industry?: string;
  experimental_industries?: string | string[];
};

export type AleadsSearchResult = {
  rows: AleadsPersonRow[];
  total: number;
  /** How many of the total A-Leads lets one search page through. */
  viewable: number;
};

export async function aleadsAdvancedSearch(
  advancedFilters: Record<string, unknown>,
  page: number
): Promise<AleadsSearchResult> {
  const json = await aleadsPost<{
    data?: AleadsPersonRow[];
    // The live API says metaData; the docs say meta_data.
    metaData?: { total_count?: number; viewable_leads_count?: number };
    meta_data?: { total_count?: number; viewable_leads_count?: number };
  }>("/advanced-search", {
    advanced_filters: advancedFilters,
    current_page: page,
    search_type: "total",
  });
  const rows = Array.isArray(json?.data) ? json.data : [];
  const meta = json?.metaData ?? json?.meta_data;
  return {
    rows,
    total: Number(meta?.total_count ?? rows.length) || 0,
    viewable: Number(meta?.viewable_leads_count ?? 0) || 0,
  };
}

export type AleadsEmailResult = {
  email: string | null;
  /** A-Leads' words, e.g. quality "good", result "ok". */
  quality: string | null;
  result: string | null;
  catchAll: boolean;
};

type AleadsEmailReply = {
  email?: string | null;
  quality?: string | null;
  result?: string | null;
  catch_all_status?: boolean | null;
};

export async function aleadsFindEmail(documentId: string): Promise<AleadsEmailResult> {
  const json = await aleadsPost<{ data?: AleadsEmailReply & { response?: AleadsEmailReply } }>("/find-email", {
    data: { document_id: documentId },
  });
  // Live replies put the email straight on data (21 Dec); the docs show data.response.
  const r: AleadsEmailReply = json?.data?.response ?? json?.data ?? {};
  const email = typeof r.email === "string" && r.email.includes("@") ? r.email.trim().toLowerCase() : null;
  return {
    email,
    quality: r.quality ?? null,
    result: r.result ?? null,
    catchAll: r.catch_all_status === true,
  };
}

/** 15 credits, only when a number is found. Takes a LinkedIn URL or username. */
export async function aleadsFindPhone(linkedin: string): Promise<string | null> {
  const json = await aleadsPost<{ data?: { response?: { phone_number?: string | null } } }>(
    "/find-phone",
    { data: { linkedin_username: linkedin } }
  );
  const phone = json?.data?.response?.phone_number;
  return typeof phone === "string" && phone.trim() ? phone.trim() : null;
}

/** One company row from Company Search or Similar Companies. */
export type AleadsCompanyRow = {
  company_id?: number;
  company_name?: string;
  domain?: string;
  website?: string;
  company_linkedin_url?: string;
  industry?: string;
  size_range?: string;
  mapped_company_size?: number;
  company_headcount?: number;
  employees_count?: number;
  hq_full_address?: string;
  categories_and_keywords?: string[];
  description_metadata_raw?: string;
};

export async function aleadsCompanySearch(
  companyFilters: Record<string, unknown>,
  page: number
): Promise<{ rows: AleadsCompanyRow[]; total: number; viewable: number }> {
  // Live shape (21 Dec): { data: { results, totalCount, viewableLeadsCount } }.
  const json = await aleadsPost<{
    data?: AleadsCompanyRow[] | { results?: AleadsCompanyRow[]; totalCount?: number; viewableLeadsCount?: number };
  }>("/", { company_filters: companyFilters, current_page: page }, `${GATEWAY}/company-search`);
  const data = json?.data;
  const rows = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];
  const meta = Array.isArray(data) ? undefined : data;
  return {
    rows,
    total: Number(meta?.totalCount ?? rows.length) || 0,
    viewable: Number(meta?.viewableLeadsCount ?? 0) || 0,
  };
}

export async function aleadsSimilarCompanies(
  companyIds: number[],
  page: number,
  pageSize = 25
): Promise<AleadsCompanyRow[]> {
  const json = await aleadsPost<{ data?: AleadsCompanyRow[] }>(
    "/similar",
    { company_ids: companyIds.map(String), page, page_size: pageSize },
    `${GATEWAY}/company-search`
  );
  return Array.isArray(json?.data) ? json.data : [];
}
