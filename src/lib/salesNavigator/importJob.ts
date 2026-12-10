/**
 * Background Sales Nav import jobs backed by sales_nav_import_runs + Apify .start().
 * Segmented imports split by team size. Years sub-splits are Unipile-only (fast total_count).
 */

import {
  SalesNavScrapeError,
  abortApifyRun,
  fetchSalesNavSearchDataset,
  getApifyRunState,
  startSalesNavSearch,
  type SalesNavImportedLead,
} from "@/lib/apify/salesNavigatorSearch";
import { estimateSalesNavShortCostUsd } from "@/lib/salesNavigator/apifyCost";
import {
  planSalesNavImportSegments,
  type SalesNavImportSegmentPlan,
} from "@/lib/salesNavigator/importSegments";
import { toSalesNavImportLeadSnapshot } from "@/lib/salesNavigator/importLeadSnapshot";
import {
  jobDisplayTargetCount,
  salesNavLeadDedupeKey,
} from "@/lib/salesNavigator/importProgress";
import {
  apifyTakePagesForRequest,
  normalizeRequestedTakePages,
  salesNavGlobalLeadCapFromPages,
  salesNavLeadTarget,
} from "@/lib/salesNavigator/importSizing";
import { upsertSalesNavLeadsToCache } from "@/lib/salesNavigator/upsertSalesNavLeadsToCache";
import { getSalesNavSessionCookie } from "@/lib/salesNavigator/sessionStore";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type SalesNavImportJobStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed";

export type SalesNavImportProvider = "apify" | "unipile";

export type SalesNavImportJobRow = {
  id: string;
  coach_id: string;
  status: SalesNavImportJobStatus;
  name: string | null;
  sales_nav_url: string | null;
  take_pages: number | null;
  requested_take_pages: number | null;
  scraped_count: number;
  progress_count: number;
  cache_inserted: number;
  cache_updated: number;
  cache_skipped: number;
  estimated_cost_usd: number | string | null;
  duration_ms: number | null;
  error_message: string | null;
  apify_run_id: string | null;
  apify_dataset_id: string | null;
  provider: SalesNavImportProvider;
  unipile_account_id: string | null;
  unipile_cursor: string | null;
  lead_snapshot: unknown;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  segmented: boolean;
  segment_index: number;
  segment_total: number;
  segment_plan: SalesNavImportSegmentPlan[] | null;
  list_id: string | null;
  save_list_id: string | null;
  saved_to_list: boolean;
};

const JOB_SELECT =
  "id, coach_id, status, name, sales_nav_url, take_pages, requested_take_pages, scraped_count, progress_count, cache_inserted, cache_updated, cache_skipped, estimated_cost_usd, duration_ms, error_message, apify_run_id, apify_dataset_id, provider, unipile_account_id, unipile_cursor, lead_snapshot, started_at, finished_at, created_at, segmented, segment_index, segment_total, segment_plan, list_id, save_list_id, saved_to_list";

const TERMINAL_APIFY = new Set([
  "SUCCEEDED",
  "FAILED",
  "ABORTED",
  "TIMED-OUT",
]);

function asStatus(v: unknown): SalesNavImportJobStatus {
  if (
    v === "pending" ||
    v === "running" ||
    v === "succeeded" ||
    v === "failed"
  ) {
    return v;
  }
  return "succeeded";
}

export function parseSegmentPlan(value: unknown): SalesNavImportSegmentPlan[] | null {
  if (!Array.isArray(value)) return null;
  const out: SalesNavImportSegmentPlan[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.salesNavUrl !== "string" || !r.salesNavUrl.trim()) continue;
    out.push({
      id: typeof r.id === "string" ? r.id : String(out.length),
      label: typeof r.label === "string" ? r.label : `Segment ${out.length + 1}`,
      salesNavUrl: r.salesNavUrl,
      teamSize: typeof r.teamSize === "string" ? r.teamSize : null,
      yearsAtCompany:
        r.yearsAtCompany === "1" ||
        r.yearsAtCompany === "2" ||
        r.yearsAtCompany === "3" ||
        r.yearsAtCompany === "4" ||
        r.yearsAtCompany === "5"
          ? r.yearsAtCompany
          : null,
      yearsInRole:
        r.yearsInRole === "1" ||
        r.yearsInRole === "2" ||
        r.yearsInRole === "3" ||
        r.yearsInRole === "4" ||
        r.yearsInRole === "5"
          ? r.yearsInRole
          : null,
      status:
        r.status === "pending" ||
        r.status === "running" ||
        r.status === "succeeded" ||
        r.status === "failed" ||
        r.status === "skipped"
          ? r.status
          : "pending",
      scrapedCount: Number(r.scrapedCount ?? 0),
      cacheInserted: Number(r.cacheInserted ?? 0),
      cacheUpdated: Number(r.cacheUpdated ?? 0),
      errorMessage:
        typeof r.errorMessage === "string" ? r.errorMessage : null,
      searchTotalCount:
        typeof r.searchTotalCount === "number" &&
        Number.isFinite(r.searchTotalCount) &&
        r.searchTotalCount >= 0
          ? Math.floor(r.searchTotalCount)
          : null,
      // Dropping these split the "rest" step again on every tick: an endless
      // "rest · rest · rest" loop over the same people (Paul O'Rourke-Walker, 3 Dec).
      ...(r.catchUp === true ? { catchUp: true } : {}),
      ...(typeof r.zeroUniquePages === "number" && Number.isFinite(r.zeroUniquePages)
        ? { zeroUniquePages: r.zeroUniquePages }
        : {}),
    });
  }
  return out.length > 0 ? out : null;
}

export function requestedPagesForJob(job: {
  requested_take_pages?: number | null;
  take_pages?: number | null;
}): number {
  if (
    typeof job.requested_take_pages === "number" &&
    Number.isFinite(job.requested_take_pages) &&
    job.requested_take_pages > 0
  ) {
    return normalizeRequestedTakePages(job.requested_take_pages);
  }
  return normalizeRequestedTakePages(job.take_pages ?? 1);
}

export function targetCountForJob(job: {
  requested_take_pages?: number | null;
  take_pages?: number | null;
  progress_count?: number;
  segment_plan?: Array<{ searchTotalCount?: number | null }> | null;
}): number {
  const pages = requestedPagesForJob(job);
  return jobDisplayTargetCount({
    pageTarget: salesNavLeadTarget(pages),
    progressCount: job.progress_count,
    segmentPlan: job.segment_plan,
    importAll: salesNavGlobalLeadCapFromPages(pages) == null,
  });
}

function activeSegmentUrl(job: SalesNavImportJobRow): string | null {
  if (!job.segmented || !job.segment_plan?.length) {
    return job.sales_nav_url;
  }
  const seg = job.segment_plan[job.segment_index];
  return seg?.salesNavUrl ?? job.sales_nav_url;
}

type SalesNavImportLeadSnapshot = ReturnType<typeof toSalesNavImportLeadSnapshot>;

/**
 * Append a page of results, keeping Sales Nav's order. A person seen again
 * keeps their first (best) position and segment, with the fresher details.
 */
export function mergeSalesNavLeadSnapshots(
  existing: SalesNavImportLeadSnapshot[],
  incoming: SalesNavImportedLead[],
  segment?: number
): SalesNavImportLeadSnapshot[] {
  const byKey = new Map<string, SalesNavImportLeadSnapshot>();
  for (const row of existing) {
    const key = salesNavLeadDedupeKey(row);
    if (key) byKey.set(key, row);
  }
  for (const lead of incoming) {
    const snap = toSalesNavImportLeadSnapshot(lead);
    const key = salesNavLeadDedupeKey(snap);
    if (!key) continue;
    const prior = byKey.get(key);
    const keepSegment = prior ? prior.segment : segment;
    byKey.set(key, keepSegment == null ? snap : { ...snap, segment: keepSegment });
  }
  return [...byKey.values()];
}

/**
 * Best-first order across a split import. Each segment comes back in Sales
 * Nav's relevance order, so take #1 from every segment, then #2, and so on,
 * instead of all of segment 1 before any of segment 2.
 */
export function rankSalesNavSnapshot<T extends { segment?: number }>(
  snapshot: T[]
): T[] {
  const bySegment = new Map<number, T[]>();
  for (const row of snapshot) {
    const segment = row.segment ?? 0;
    const bucket = bySegment.get(segment);
    if (bucket) bucket.push(row);
    else bySegment.set(segment, [row]);
  }
  if (bySegment.size <= 1) return snapshot.slice();
  const buckets = [...bySegment.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, rows]) => rows);
  const out: T[] = [];
  const longest = Math.max(...buckets.map((rows) => rows.length));
  for (let i = 0; i < longest; i += 1) {
    for (const rows of buckets) {
      if (i < rows.length) out.push(rows[i]!);
    }
  }
  return out;
}

async function markFailed(
  jobId: string,
  startedAt: string | null,
  message: string
): Promise<void> {
  const finishedAt = new Date().toISOString();
  const startMs = startedAt ? Date.parse(startedAt) : NaN;
  const durationMs = Number.isFinite(startMs)
    ? Math.max(0, Date.now() - startMs)
    : null;
  await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({
      status: "failed",
      error_message: message.slice(0, 2000),
      finished_at: finishedAt,
      duration_ms: durationMs,
    })
    .eq("id", jobId);
}

async function startSegmentRun(opts: {
  jobId: string;
  segment: SalesNavImportSegmentPlan;
  segmentIndex: number;
  segmentPlan: SalesNavImportSegmentPlan[];
  requestedTakePages: number;
  segmented: boolean;
  cookie?: string;
  userAgent?: string;
}): Promise<{ apifyRunId: string; apifyDatasetId: string | null; takePages: number }> {
  const takePages = apifyTakePagesForRequest(opts.requestedTakePages, {
    skipOverfetch: opts.segmented,
  });
  const started = await startSalesNavSearch({
    salesNavUrl: opts.segment.salesNavUrl,
    cookie: opts.cookie,
    userAgent: opts.userAgent,
    takePages,
  });

  const nextPlan = opts.segmentPlan.map((seg, idx) =>
    idx === opts.segmentIndex
      ? { ...seg, status: "running" as const, errorMessage: null }
      : seg
  );

  const { error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({
      status: "running",
      apify_run_id: started.apifyRunId,
      apify_dataset_id: started.apifyDatasetId,
      take_pages: started.takePages,
      progress_count: 0,
      segment_index: opts.segmentIndex,
      segment_plan: nextPlan,
      error_message: null,
    })
    .eq("id", opts.jobId);

  if (error) throw new Error(error.message);

  return {
    apifyRunId: started.apifyRunId,
    apifyDatasetId: started.apifyDatasetId,
    takePages: started.takePages,
  };
}

async function finalizeSucceeded(opts: {
  job: SalesNavImportJobRow;
  datasetId: string;
}): Promise<SalesNavImportJobRow> {
  const takePages = Math.max(1, opts.job.take_pages ?? 1);
  let leads: SalesNavImportedLead[];
  try {
    leads = await fetchSalesNavSearchDataset({
      datasetId: opts.datasetId,
      takePages,
    });
  } catch (err) {
    const message =
      err instanceof SalesNavScrapeError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Import failed while reading Apify dataset.";
    await markFailed(opts.job.id, opts.job.started_at, message);
    const failed = await loadImportJob(opts.job.id);
    if (!failed) throw new Error(message);
    return failed;
  }

  const segmentUrl = activeSegmentUrl(opts.job);
  const cache = await upsertSalesNavLeadsToCache({
    leads,
    salesNavUrl: segmentUrl,
  });

  const requestedTakePages = requestedPagesForJob(opts.job);
  const segmentPlan = opts.job.segment_plan ?? [];
  const segmentIndex = opts.job.segment_index;
  const updatedPlan = segmentPlan.map((seg, idx) =>
    idx === segmentIndex
      ? {
          ...seg,
          status: "succeeded" as const,
          scrapedCount: leads.length,
          cacheInserted: cache.inserted,
          cacheUpdated: cache.updated,
          errorMessage: null,
        }
      : seg
  );

  const priorSnapshot = Array.isArray(opts.job.lead_snapshot)
    ? (opts.job.lead_snapshot as SalesNavImportLeadSnapshot[])
    : [];
  const mergedSnapshot = mergeSalesNavLeadSnapshots(priorSnapshot, leads);

  const totalInserted =
    (opts.job.cache_inserted ?? 0) + cache.inserted;
  const totalUpdated = (opts.job.cache_updated ?? 0) + cache.updated;
  const totalSkipped = (opts.job.cache_skipped ?? 0) + cache.skipped;
  const totalScraped = mergedSnapshot.length;

  const hasMoreSegments =
    opts.job.segmented &&
    segmentIndex + 1 < (opts.job.segment_total ?? updatedPlan.length);

  if (hasMoreSegments) {
    const nextIndex = segmentIndex + 1;
    const nextSegment = updatedPlan[nextIndex];
    if (!nextSegment) {
      throw new Error("Missing next import segment.");
    }

    const { error: midError } = await supabaseAdmin
      .from("sales_nav_import_runs")
      .update({
        status: "running",
        scraped_count: totalScraped,
        progress_count: totalScraped,
        cache_inserted: totalInserted,
        cache_updated: totalUpdated,
        cache_skipped: totalSkipped,
        lead_snapshot: mergedSnapshot,
        segment_plan: updatedPlan,
        segment_index: nextIndex,
        apify_run_id: null,
        apify_dataset_id: null,
        estimated_cost_usd: estimateSalesNavShortCostUsd(
          takePages * (nextIndex + 1)
        ),
      })
      .eq("id", opts.job.id)
      .in("status", ["pending", "running"]);

    if (midError) {
      throw new Error(midError.message || "Could not advance import segment.");
    }

    const session = await getSalesNavSessionCookie(opts.job.coach_id);
    await startSegmentRun({
      jobId: opts.job.id,
      segment: nextSegment,
      segmentIndex: nextIndex,
      segmentPlan: updatedPlan,
      requestedTakePages,
      segmented: true,
      cookie: session?.cookie,
      userAgent: session?.userAgent ?? undefined,
    });

    const refreshed = await loadImportJob(opts.job.id);
    if (!refreshed) throw new Error("Could not load import after segment advance.");
    return refreshed;
  }

  const finishedAt = new Date().toISOString();
  const startMs = opts.job.started_at
    ? Date.parse(opts.job.started_at)
    : Date.parse(opts.job.created_at);
  const durationMs = Number.isFinite(startMs)
    ? Math.max(0, Date.now() - startMs)
    : null;

  const segmentCount = Math.max(1, opts.job.segment_total ?? 1);
  const estimatedPages = takePages * segmentCount;

  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({
      status: "succeeded",
      scraped_count: totalScraped,
      progress_count: totalScraped,
      cache_inserted: totalInserted,
      cache_updated: totalUpdated,
      cache_skipped: totalSkipped,
      lead_snapshot: mergedSnapshot,
      segment_plan: updatedPlan,
      apify_dataset_id: opts.datasetId,
      error_message: null,
      finished_at: finishedAt,
      duration_ms: durationMs,
      estimated_cost_usd: estimateSalesNavShortCostUsd(estimatedPages),
    })
    .eq("id", opts.job.id)
    .in("status", ["pending", "running"])
    .select(JOB_SELECT)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || "Could not finalize import job.");
  }
  if (!data) {
    const existing = await loadImportJob(opts.job.id);
    if (existing) return existing;
    throw new Error("Could not finalize import job.");
  }

  return mapJobRow(data as Record<string, unknown>);
}

function mapJobRow(r: Record<string, unknown>): SalesNavImportJobRow {
  return {
    id: String(r.id),
    coach_id: String(r.coach_id),
    status: asStatus(r.status),
    name: typeof r.name === "string" ? r.name : null,
    sales_nav_url: typeof r.sales_nav_url === "string" ? r.sales_nav_url : null,
    take_pages:
      typeof r.take_pages === "number" && Number.isFinite(r.take_pages)
        ? r.take_pages
        : null,
    requested_take_pages:
      typeof r.requested_take_pages === "number" &&
      Number.isFinite(r.requested_take_pages)
        ? r.requested_take_pages
        : null,
    scraped_count: Number(r.scraped_count ?? 0),
    progress_count: Number(r.progress_count ?? 0),
    cache_inserted: Number(r.cache_inserted ?? 0),
    cache_updated: Number(r.cache_updated ?? 0),
    cache_skipped: Number(r.cache_skipped ?? 0),
    estimated_cost_usd: (r.estimated_cost_usd as number | string | null) ?? 0,
    duration_ms:
      typeof r.duration_ms === "number" && Number.isFinite(r.duration_ms)
        ? r.duration_ms
        : null,
    error_message:
      typeof r.error_message === "string" ? r.error_message : null,
    apify_run_id:
      typeof r.apify_run_id === "string" ? r.apify_run_id : null,
    apify_dataset_id:
      typeof r.apify_dataset_id === "string" ? r.apify_dataset_id : null,
    provider: r.provider === "unipile" ? "unipile" : "apify",
    unipile_account_id:
      typeof r.unipile_account_id === "string" ? r.unipile_account_id : null,
    unipile_cursor:
      typeof r.unipile_cursor === "string" ? r.unipile_cursor : null,
    lead_snapshot: r.lead_snapshot,
    started_at: typeof r.started_at === "string" ? r.started_at : null,
    finished_at: typeof r.finished_at === "string" ? r.finished_at : null,
    created_at: String(r.created_at),
    segmented: Boolean(r.segmented),
    segment_index: Number(r.segment_index ?? 0),
    segment_total: Number(r.segment_total ?? 1),
    segment_plan: parseSegmentPlan(r.segment_plan),
    list_id: typeof r.list_id === "string" ? r.list_id : null,
    save_list_id: typeof r.save_list_id === "string" ? r.save_list_id : null,
    saved_to_list: Boolean(r.saved_to_list),
  };
}

export async function createSalesNavImportJob(opts: {
  coachId: string;
  salesNavUrl: string;
  name?: string | null;
  cookie?: string;
  userAgent?: string;
  takePages?: number;
  autoSegment?: boolean;
}): Promise<{
  jobId: string;
  takePages: number;
  requestedTakePages: number;
  estimatedCostUsd: number;
  targetCount: number;
  segmented: boolean;
  segmentTotal: number;
  segmentLabels: string[];
}> {
  const requestedTakePages = normalizeRequestedTakePages(opts.takePages);
  const targetCount = salesNavLeadTarget(requestedTakePages);
  const segments = planSalesNavImportSegments({
    salesNavUrl: opts.salesNavUrl,
    targetLeadCount: targetCount,
    autoSegment: opts.autoSegment,
  });
  const segmented = segments.length > 1;
  const firstSegment = segments[0]!;

  const takePages = apifyTakePagesForRequest(requestedTakePages, {
    skipOverfetch: segmented,
  });

  const started = await startSalesNavSearch({
    salesNavUrl: firstSegment.salesNavUrl,
    cookie: opts.cookie,
    userAgent: opts.userAgent,
    takePages,
  });

  const estimatedCostUsd = estimateSalesNavShortCostUsd(
    takePages * segments.length
  );
  const now = new Date().toISOString();

  const segmentPlan = segments.map((seg, idx) =>
    idx === 0 ? { ...seg, status: "running" as const } : seg
  );

  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .insert({
      coach_id: opts.coachId,
      sales_nav_url: opts.salesNavUrl.trim() || null,
      name: opts.name?.trim() || null,
      take_pages: started.takePages,
      requested_take_pages: requestedTakePages,
      scraped_count: 0,
      progress_count: 0,
      cache_inserted: 0,
      cache_updated: 0,
      cache_skipped: 0,
      saved_to_list: false,
      profile_scraper_mode: "Short",
      estimated_cost_usd: estimatedCostUsd,
      status: "running",
      provider: "apify",
      apify_run_id: started.apifyRunId,
      apify_dataset_id: started.apifyDatasetId,
      lead_snapshot: [],
      started_at: now,
      segmented,
      segment_index: 0,
      segment_total: segments.length,
      segment_plan: segmentPlan,
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(error?.message || "Could not create import job row.");
  }

  return {
    jobId: data.id as string,
    takePages: started.takePages,
    requestedTakePages,
    estimatedCostUsd,
    targetCount,
    segmented,
    segmentTotal: segments.length,
    segmentLabels: segments.map((s) => s.label),
  };
}

export async function loadImportJob(
  jobId: string
): Promise<SalesNavImportJobRow | null> {
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select(JOB_SELECT)
    .eq("id", jobId.trim())
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapJobRow(data as Record<string, unknown>);
}

const SYNC_LOCK_MS = 45_000;

async function tryAcquireImportSyncLock(
  jobId: string
): Promise<string | null> {
  const until = new Date(Date.now() + SYNC_LOCK_MS).toISOString();
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({ sync_lock_until: until })
    .eq("id", jobId)
    .in("status", ["pending", "running"])
    .or(`sync_lock_until.is.null,sync_lock_until.lt."${now}"`)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("sales nav import sync lock:", error.message);
    return until;
  }
  if (!data?.id) return null;
  return until;
}

async function releaseImportSyncLock(jobId: string, until: string) {
  await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({ sync_lock_until: null })
    .eq("id", jobId)
    .eq("sync_lock_until", until);
}

export type CurrentSalesNavImport = { id: string; name: string | null; progressCount: number };

/**
 * The import a new one would run into: the one running now, or the next in
 * line. One runs at a time per coach; "pending" ones wait their turn (8 Dec).
 */
export async function currentSalesNavImport(coachId: string): Promise<CurrentSalesNavImport | null> {
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select("id, name, status, progress_count")
    .eq("coach_id", coachId)
    .in("status", ["pending", "running"])
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const row = data?.find((r) => r.status === "running") ?? data?.[0];
  return row ? { id: String(row.id), name: row.name?.trim() || null, progressCount: Number(row.progress_count ?? 0) } : null;
}

/** On a cancelled import until the minute tick has saved the people it found. */
export const CANCELLED_SAVING = "Cancelled to start another import. Saving the people it found.";

/** The coach chose to cancel it for a newer one. saveCancelledImports then keeps the people it found. */
export async function cancelSalesNavImport(jobId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({
      status: "failed",
      error_message: CANCELLED_SAVING,
      finished_at: new Date().toISOString(),
      sync_lock_until: null,
    })
    .eq("id", jobId)
    .in("status", ["pending", "running"]);
  if (error) throw new Error(error.message);
}

/** Start the oldest waiting import of every coach who has none running. */
async function startWaitingSalesNavImports(): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select("id, coach_id, status")
    .in("status", ["pending", "running"])
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  for (const id of nextToStart(data ?? [])) {
    await supabaseAdmin
      .from("sales_nav_import_runs")
      .update({ status: "running", started_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "pending");
  }
}

/** Oldest first in, so the first waiting one of each coach with nothing running. */
export function nextToStart(rows: { id: string; coach_id: string; status: string }[]): string[] {
  const busy = new Set(rows.filter((r) => r.status === "running").map((r) => r.coach_id));
  const out: string[] = [];
  for (const r of rows) {
    if (r.status !== "pending" || busy.has(r.coach_id)) continue;
    busy.add(r.coach_id);
    out.push(r.id);
  }
  return out;
}

/**
 * Poll Apify or Unipile for a running job; finalize when the run finishes.
 * Safe to call from client poll + cron.
 */
export async function syncSalesNavImportJob(
  jobId: string
): Promise<SalesNavImportJobRow> {
  const job = await loadImportJob(jobId);
  if (!job) {
    throw new Error("Import job not found.");
  }

  // Waiting its turn: the minute tick starts it.
  if (job.status !== "running") {
    return job;
  }

  const lockUntil = await tryAcquireImportSyncLock(job.id);
  if (!lockUntil) {
    return job;
  }

  try {
    return await syncSalesNavImportJobLocked(job);
  } finally {
    await releaseImportSyncLock(job.id, lockUntil);
  }
}

async function syncSalesNavImportJobLocked(
  job: SalesNavImportJobRow
): Promise<SalesNavImportJobRow> {
  if (job.provider === "unipile") {
    const { syncUnipileSalesNavImportJob } = await import(
      "@/lib/unipile/salesNavImportJob"
    );
    return syncUnipileSalesNavImportJob(job);
  }

  if (!job.apify_run_id) {
    await markFailed(job.id, job.started_at, "Missing Apify run id.");
    return (await loadImportJob(job.id))!;
  }

  let state;
  try {
    state = await getApifyRunState(job.apify_run_id);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not read Apify run status.";
    if (/not found/i.test(message)) {
      await markFailed(job.id, job.started_at, message);
      return (await loadImportJob(job.id))!;
    }
    return job;
  }

  const priorSnapshotCount = Array.isArray(job.lead_snapshot)
    ? job.lead_snapshot.length
    : 0;
  const progressCount = Math.max(
    job.progress_count,
    priorSnapshotCount + state.itemCount
  );

  const segmentTarget = salesNavLeadTarget(requestedPagesForJob(job));

  if (
    job.segmented &&
    state.status === "RUNNING" &&
    state.itemCount >= segmentTarget &&
    segmentTarget > 0
  ) {
    try {
      await abortApifyRun(job.apify_run_id);
    } catch {
      // Best-effort — finalize on next poll if abort fails.
    }
  }

  const intentionalAbort =
    state.status === "ABORTED" &&
    job.segmented &&
    state.itemCount >= segmentTarget &&
    segmentTarget > 0;

  if (
    progressCount !== job.progress_count ||
    (state.datasetId && state.datasetId !== job.apify_dataset_id)
  ) {
    await supabaseAdmin
      .from("sales_nav_import_runs")
      .update({
        progress_count: progressCount,
        apify_dataset_id: state.datasetId ?? job.apify_dataset_id,
        status: "running",
      })
      .eq("id", job.id);
  }

  if (!TERMINAL_APIFY.has(state.status) && !intentionalAbort) {
    const refreshed = await loadImportJob(job.id);
    return (
      refreshed ?? { ...job, progress_count: progressCount, status: "running" }
    );
  }

  if (state.status !== "SUCCEEDED" && !intentionalAbort) {
    await markFailed(
      job.id,
      job.started_at,
      `Apify run ${state.status.toLowerCase()}.`
    );
    return (await loadImportJob(job.id))!;
  }

  const datasetId = state.datasetId ?? job.apify_dataset_id;
  if (!datasetId) {
    await markFailed(
      job.id,
      job.started_at,
      "Apify run succeeded without a dataset."
    );
    return (await loadImportJob(job.id))!;
  }

  return finalizeSucceeded({ job, datasetId });
}

/** Cron helper: start the next waiting imports, then advance the running ones. */
export async function syncAllRunningSalesNavImportJobs(limit = 20): Promise<{
  checked: number;
  succeeded: number;
  failed: number;
  stillRunning: number;
}> {
  await startWaitingSalesNavImports();
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select("id")
    .eq("status", "running")
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) throw new Error(error.message);

  let succeeded = 0;
  let failed = 0;
  let stillRunning = 0;

  for (const row of data ?? []) {
    try {
      const job = await syncSalesNavImportJob(String(row.id));
      if (job.status === "succeeded") succeeded += 1;
      else if (job.status === "failed") failed += 1;
      else stillRunning += 1;
    } catch (err) {
      console.error(
        "syncSalesNavImportJob failed:",
        row.id,
        err instanceof Error ? err.message : err
      );
      stillRunning += 1;
    }
  }

  return {
    checked: (data ?? []).length,
    succeeded,
    failed,
    stillRunning,
  };
}
