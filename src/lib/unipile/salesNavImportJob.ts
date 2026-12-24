/**
 * Background Sales Nav import via Unipile search pagination.
 * Same sales_nav_import_runs table as Apify — do not replace the cookie scrape.
 *
 * Uses the same team-size URL split as Apify so cache rows get a single
 * COMPANY_HEADCOUNT stamp (search results do not include headcount).
 * When Unipile paging.total_count shows a band still ≥ 2,500, that segment
 * is rewritten into years-at-company (then years-in-role) URLs so import
 * can continue past LinkedIn’s extract cap.
 */

import { salesNavLeadListId, SalesNavImportRejectedError } from "@/lib/salesNavigator/classifySalesNavUrl";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";
import { isSalesNavSearchUrl } from "@/lib/salesNavigator/isSalesNavSearchUrl";
import { toSalesNavImportLeadSnapshot } from "@/lib/salesNavigator/importLeadSnapshot";
import {
  CANCELLED_SAVING,
  cancelSalesNavImport,
  currentSalesNavImport,
  loadImportJob,
  mergeSalesNavLeadSnapshots,
  requestedPagesForJob,
  type SalesNavImportJobRow,
} from "@/lib/salesNavigator/importJob";
import {
  planSalesNavImportSegments,
  shouldProbeSalesNavExtractCap,
  spliceSegmentPlan,
  subSplitOverExtractCap,
  withCatchUpSegment,
  SALES_NAV_EXTRACT_CAP,
  type SalesNavImportSegmentPlan,
} from "@/lib/salesNavigator/importSegments";
import {
  segmentScrapedCap,
  shouldFinishUnipileSegment,
} from "@/lib/salesNavigator/importProgress";
import {
  normalizeRequestedTakePages,
  salesNavGlobalLeadCapFromPages,
  salesNavLeadTarget,
} from "@/lib/salesNavigator/importSizing";
import { upsertSalesNavLeadsToCache } from "@/lib/salesNavigator/upsertSalesNavLeadsToCache";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { flushSalesNavSnapshotToList } from "@/lib/salesNavigator/flushImportToList";
import { isUnipileConfigured, linkedInSearch, unipileLinkedInAccountError } from "@/lib/unipile/client";
import {
  nextUnipileUrlSearchCursor,
  salesNavUrlForUnipile,
} from "@/lib/unipile/linkedinSearchCursor";
import { parseSalesNavSearchUrl } from "@/lib/salesNavigator/parseSalesNavFilters";
import { salesNavSearchAccount } from "@/lib/unipile/linkedinSearchAccount";
import { mapUnipileSearchItem } from "@/lib/unipile/salesNavLeads";

const UNIPILE_PAGE_SIZE = 100;
/** Pages per poll/tick — keep each sync under typical serverless time. */
const PAGES_PER_SYNC = 12;
const PAGE_DELAY_MS = 250;
/** Coach GET is 60s; stop the tick in time to persist cursor. Cron ticks can chain. */
const TICK_BUDGET_MS = 20_000;
const SEARCH_TIMEOUT_MS = 20_000;

const syncInFlight = new Map<string, Promise<SalesNavImportJobRow>>();

export function isRetryableUnipileSearch(res: {
  ok: boolean;
  status: number;
  error?: string;
}): boolean {
  if (res.ok) return false;
  // 502 and the 520s are Unipile or its front door being down for a moment: they ended Paul Elson's imports (4 and 5 Dec).
  if ([429, 502, 503, 504].includes(res.status) || (res.status >= 520 && res.status <= 527)) return true;
  const blob = `${res.error ?? ""}`.toLowerCase();
  return (
    res.status === 0 &&
    (blob.includes("timed out") ||
      blob.includes("timeout") ||
      blob.includes("network") ||
      blob.includes("fetch"))
  );
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function isStatementTimeout(error: { code?: string; message?: string }) {
  return (
    error.code === "57014" ||
    /statement timeout|canceling statement/i.test(error.message ?? "")
  );
}

type LeadSnapshot = ReturnType<typeof toSalesNavImportLeadSnapshot>;

/** Put everyone found into the pool and the import's own list. Safe to repeat: people already there are skipped. */
async function saveFoundPeople(job: SalesNavImportJobRow, snapshot: LeadSnapshot[]): Promise<void> {
  const listId = job.list_id?.trim();
  const saveListId = job.save_list_id?.trim();
  if (!listId && !saveListId) return;
  const base = { coachId: job.coach_id, snapshot, rankedAt: job.created_at };
  if (listId) await flushSalesNavSnapshotToList({ ...base, listId, kind: "pool" });
  if (saveListId) await flushSalesNavSnapshotToList({ ...base, listId: saveListId, kind: "audience" });
  await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({ saved_to_list: true })
    .eq("id", job.id);
}

/**
 * Save the people cancelled imports had found (8 Dec). The minute tick runs it:
 * a big one takes longer than the coach's request may. The lock keeps two ticks
 * off the same one, and a save that breaks is tried again when it runs out.
 */
export async function saveCancelledImports(): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select("id")
    .eq("status", "failed")
    .eq("error_message", CANCELLED_SAVING)
    .limit(5);
  if (error) throw new Error(error.message);
  for (const { id } of data ?? []) {
    try {
      const { data: mine } = await supabaseAdmin
        .from("sales_nav_import_runs")
        .update({ sync_lock_until: new Date(Date.now() + 300_000).toISOString() })
        .eq("id", id)
        .eq("error_message", CANCELLED_SAVING)
        .or(`sync_lock_until.is.null,sync_lock_until.lt."${new Date().toISOString()}"`)
        .select("id");
      const job = mine?.length ? await loadImportJob(id) : null;
      if (!job) continue;
      const found = Array.isArray(job.lead_snapshot) ? (job.lead_snapshot as LeadSnapshot[]) : [];
      const keep = found.length > 0 && Boolean(job.list_id || job.save_list_id);
      if (keep) await saveFoundPeople(job, found);
      const kept = keep ? ` We saved the ${found.length.toLocaleString("en-GB")} people it had found.` : "";
      await supabaseAdmin
        .from("sales_nav_import_runs")
        .update({ error_message: `Cancelled to start another import.${kept}`, sync_lock_until: null })
        .eq("id", id);
    } catch (err) {
      console.error("save people from a cancelled import:", id, err instanceof Error ? err.message : err);
    }
  }
}

/** An import that breaks part way still saves the people it `found`. A cancelled one is saved by saveCancelledImports. */
async function markFailed(
  job: SalesNavImportJobRow,
  reason: string,
  found: LeadSnapshot[] = []
): Promise<SalesNavImportJobRow> {
  const jobId = job.id;
  // Never show a coach a web page's code.
  const why = reason.trim().startsWith("<") ? "LinkedIn stopped answering." : reason;
  const finishedAt = new Date().toISOString();
  const startMs = Date.parse(job.started_at || job.created_at);
  const durationMs = Number.isFinite(startMs)
    ? Math.max(0, Date.now() - startMs)
    : null;
  const { data: ended } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .update({
      status: "failed",
      error_message: why.slice(0, 2000),
      finished_at: finishedAt,
      duration_ms: durationMs,
    })
    .eq("id", jobId)
    .neq("status", "failed")
    .select("id");
  if (ended?.length && found.length && (job.list_id || job.save_list_id)) {
    try {
      await saveFoundPeople(job, found);
      const kept = `${why} We saved the ${found.length.toLocaleString("en-GB")} people found before it stopped.`;
      await supabaseAdmin.from("sales_nav_import_runs").update({ error_message: kept.slice(0, 2000) }).eq("id", jobId);
    } catch (err) {
      console.error("save people from a failed import:", jobId, err instanceof Error ? err.message : err);
    }
  }
  const failed = await loadImportJob(jobId);
  if (!failed) throw new Error(why);
  return failed;
}

type UnipileSearchPage = {
  items?: Array<Record<string, unknown>>;
  cursor?: string | null;
  next_cursor?: string | null;
  paging?: {
    cursor?: string | null;
    total_count?: number | null;
  } | null;
  total_count?: number | null;
};

function nextCursorFromSearch(
  data: UnipileSearchPage | null | undefined
): string | null {
  const cursor =
    data?.cursor ||
    data?.next_cursor ||
    data?.paging?.cursor ||
    null;
  const trimmed = typeof cursor === "string" ? cursor.trim() : "";
  return trimmed || null;
}

function searchTotalCount(
  data: UnipileSearchPage | null | undefined
): number | null {
  const n = data?.paging?.total_count ?? data?.total_count;
  if (typeof n === "number" && Number.isFinite(n) && n >= 0) return n;
  return null;
}

export async function createUnipileSalesNavImportJob(opts: {
  coachId: string;
  /** BCA started it: may run on Zander's Sales Navigator when the coach has none (29 Nov). */
  allowBca?: boolean;
  salesNavUrl: string;
  name?: string | null;
  takePages?: number;
  listId?: string | null;
  saveListId?: string | null;
  /** Another import of this coach's is going: wait for it, or cancel it (the default). */
  ifRunning?: "queue" | "stop";
}): Promise<{
  jobId: string;
  /** It waits for the one before it to finish. */
  waiting: boolean;
  takePages: number;
  requestedTakePages: number;
  estimatedCostUsd: number;
  targetCount: number;
  segmented: boolean;
  segmentTotal: number;
  segmentLabels: string[];
  provider: "unipile";
}> {
  if (!isUnipileConfigured()) {
    throw new Error("Connected accounts aren't working right now. Message Support and we'll sort it.");
  }

  const salesNavUrl = opts.salesNavUrl.trim();
  if (!isSalesNavSearchUrl(salesNavUrl) && !salesNavLeadListId(salesNavUrl)) {
    throw new Error(
      "Provide a Sales Navigator people-search URL (linkedin.com/sales/search/people…)."
    );
  }

  // 1st degree on a borrowed Sales Navigator would bring in Zander's connections, not the coach's.
  const allowBca = Boolean(opts.allowBca) && !parseSalesNavSearchUrl(salesNavUrl).degrees.includes("1");
  const { accountId: unipileAccountId } = await salesNavSearchAccount(opts.coachId, { allowBca });
  const requestedTakePages = normalizeRequestedTakePages(opts.takePages);
  const targetCount = salesNavLeadTarget(requestedTakePages);
  let segments;
  try {
    segments = planSalesNavImportSegments({
      salesNavUrl,
      targetLeadCount: targetCount,
      leadLists: isUnipileV2AccountId(unipileAccountId),
    });
  } catch (err) {
    if (err instanceof SalesNavImportRejectedError) throw err;
    throw new SalesNavImportRejectedError(
      "We couldn’t read the filters on that Sales Navigator link. Open a support ticket and paste the link so we can add it.",
      "unreadable",
      true
    );
  }
  const segmented = segments.length > 1;
  // Only once the new search is known to be good, so a bad link never costs them the running one.
  const current = await currentSalesNavImport(opts.coachId);
  const waiting = Boolean(current) && opts.ifRunning === "queue";
  if (current && !waiting) await cancelSalesNavImport(current.id);
  const segmentPlan = segments.map((seg, idx) =>
    idx === 0 && !waiting ? { ...seg, status: "running" as const } : seg
  );
  const now = new Date().toISOString();

  const { data, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .insert({
      coach_id: opts.coachId,
      sales_nav_url: salesNavUrl,
      name: opts.name?.trim() || null,
      take_pages: requestedTakePages,
      requested_take_pages: requestedTakePages,
      scraped_count: 0,
      progress_count: 0,
      cache_inserted: 0,
      cache_updated: 0,
      cache_skipped: 0,
      saved_to_list: false,
      list_id: opts.listId?.trim() || null,
      save_list_id: opts.saveListId?.trim() || null,
      profile_scraper_mode: "Unipile",
      estimated_cost_usd: 0,
      status: waiting ? "pending" : "running",
      provider: "unipile",
      unipile_account_id: unipileAccountId,
      unipile_cursor: null,
      apify_run_id: null,
      apify_dataset_id: null,
      lead_snapshot: [],
      started_at: waiting ? null : now,
      segmented,
      segment_index: 0,
      segment_total: segments.length,
      segment_plan: segmentPlan,
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(error?.message || "Could not create Unipile import job.");
  }

  return {
    jobId: data.id as string,
    waiting,
    takePages: requestedTakePages,
    requestedTakePages,
    estimatedCostUsd: 0,
    targetCount,
    segmented,
    segmentTotal: segments.length,
    segmentLabels: segments.map((s) => s.label),
    provider: "unipile",
  };
}

export async function syncUnipileSalesNavImportJob(
  job: SalesNavImportJobRow
): Promise<SalesNavImportJobRow> {
  if (job.status === "succeeded" || job.status === "failed") {
    return job;
  }

  const existing = syncInFlight.get(job.id);
  if (existing) return existing;

  const promise = syncUnipileSalesNavImportJobInner(job).finally(() => {
    if (syncInFlight.get(job.id) === promise) syncInFlight.delete(job.id);
  });
  syncInFlight.set(job.id, promise);
  return promise;
}

async function syncUnipileSalesNavImportJobInner(
  job: SalesNavImportJobRow
): Promise<SalesNavImportJobRow> {

  const accountId = job.unipile_account_id?.trim();
  if (!accountId) {
    return markFailed(job, "Missing Unipile account id.");
  }

  const pages = requestedPagesForJob(job);
  const pageTarget = salesNavLeadTarget(pages);
  const globalCap = salesNavGlobalLeadCapFromPages(pages);
  const importAll = globalCap == null;
  let snapshot: LeadSnapshot[] = Array.isArray(job.lead_snapshot)
    ? (job.lead_snapshot as LeadSnapshot[])
    : [];
  let cursor = job.unipile_cursor;
  let cacheInserted = job.cache_inserted;
  let cacheUpdated = job.cache_updated;
  let cacheSkipped = job.cache_skipped;
  let segmentIndex = job.segment_index ?? 0;
  let segmentPlan = (job.segment_plan ?? []).map((s) => ({ ...s }));
  let pagesUsed = 0;
  const tickStarted = Date.now();

  const finalizeNow = () =>
    finalizeJob(job, {
      snapshot,
      cacheInserted,
      cacheUpdated,
      cacheSkipped,
      segmentPlan,
      segmentIndex,
    });

  while (
    pagesUsed < PAGES_PER_SYNC &&
    Date.now() - tickStarted < TICK_BUDGET_MS
  ) {
    if (globalCap != null && snapshot.length >= globalCap) {
      return finalizeNow();
    }

    const current = segmentPlan[segmentIndex];
    const searchUrl = salesNavUrlForUnipile(
      current?.salesNavUrl?.trim() || job.sales_nav_url?.trim() || ""
    );
    if (!isSalesNavSearchUrl(searchUrl) && !salesNavLeadListId(searchUrl)) {
      return markFailed(job, "Missing Sales Navigator search URL.", snapshot);
    }

    const segmentScraped = current?.scrapedCount ?? 0;
    const scrapedCap = segmentScrapedCap({
      searchTotalCount: current?.searchTotalCount,
      pageTarget,
      importAll,
    });
    if (segmentScraped >= scrapedCap) {
      if (segmentPlan[segmentIndex]) {
        segmentPlan[segmentIndex] = {
          ...segmentPlan[segmentIndex],
          status: "succeeded",
          errorMessage: null,
        };
      }
      const advanced = advanceSegment(segmentPlan, segmentIndex);
      if (!advanced) {
        return finalizeJob(job, {
          snapshot,
          cacheInserted,
          cacheUpdated,
          cacheSkipped,
          segmentPlan,
          segmentIndex,
        });
      }
      segmentPlan = advanced.plan;
      segmentIndex = advanced.index;
      cursor = null;
      await persistProgress(job, {
        snapshot,
        cursor: null,
        cacheInserted,
        cacheUpdated,
        cacheSkipped,
        segmentPlan,
        segmentIndex,
        done: false,
      });
      continue;
    }

    if (pagesUsed > 0) await sleep(PAGE_DELAY_MS);
    pagesUsed += 1;

    const remaining = Math.min(
      scrapedCap - segmentScraped,
      globalCap != null
        ? Math.max(0, globalCap - snapshot.length)
        : Number.POSITIVE_INFINITY
    );
    if (remaining <= 0) {
      return finalizeNow();
    }
    const isSegmentStart = !cursor && segmentScraped === 0;
    const probeForCap =
      isSegmentStart &&
      current != null &&
      remaining >= SALES_NAV_EXTRACT_CAP &&
      shouldProbeSalesNavExtractCap(current);
    const limit = Math.min(UNIPILE_PAGE_SIZE, Math.max(1, remaining));

    const res = await linkedInSearch({
      account_id: accountId,
      ...(cursor ? { cursor } : { url: searchUrl }),
      limit,
      timeoutMs: SEARCH_TIMEOUT_MS,
    });

    if (!res.ok) {
      if (isRetryableUnipileSearch(res)) {
        // Don't write — a stale overlapping tick used to persist old snapshot
        // and rewind a job that had already moved on.
        return (await loadImportJob(job.id)) ?? job;
      }
      const message = unipileLinkedInAccountError(res);
      return markFailed(job, message, snapshot);
    }

    if (probeForCap && current) {
      const total = searchTotalCount(res.data);
      if (total != null && total >= SALES_NAV_EXTRACT_CAP) {
        const children = subSplitOverExtractCap(current);
        if (children && children.length > 1) {
          segmentPlan = spliceSegmentPlan(
            segmentPlan,
            segmentIndex,
            withCatchUpSegment(current, children)
          );
          cursor = null;
          await persistProgress(job, {
            snapshot,
            cursor: null,
            cacheInserted,
            cacheUpdated,
            cacheSkipped,
            segmentPlan,
            segmentIndex,
            done: false,
          });
          continue;
        }
      }
    }

    const items = (res.data?.items ?? [])
      .map(mapUnipileSearchItem)
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .slice(0, remaining);

    const totalFromProvider = searchTotalCount(res.data);
    if (
      totalFromProvider != null &&
      segmentPlan[segmentIndex] &&
      segmentPlan[segmentIndex].searchTotalCount == null
    ) {
      segmentPlan[segmentIndex] = {
        ...segmentPlan[segmentIndex],
        searchTotalCount: totalFromProvider,
      };
    }

    const snapshotBefore = snapshot.length;
    if (items.length > 0) {
      // A busy database is worth another go next minute. Anything else would fail the same way
      // for ever, so carry on: the people still go on the list, only their shared details are missed.
      const cache = await upsertSalesNavLeadsToCache({
        leads: items,
        salesNavUrl: searchUrl,
      }).catch((err: Error) => {
        if (isStatementTimeout(err)) throw err;
        console.error("sales nav import cache:", job.id, err.message);
        return { inserted: 0, updated: 0, skipped: items.length };
      });
      cacheInserted += cache.inserted;
      cacheUpdated += cache.updated;
      cacheSkipped += cache.skipped;
      snapshot = mergeSalesNavLeadSnapshots(snapshot, items, segmentIndex);
      if (segmentPlan[segmentIndex]) {
        segmentPlan[segmentIndex] = {
          ...segmentPlan[segmentIndex],
          scrapedCount:
            (segmentPlan[segmentIndex].scrapedCount ?? 0) + items.length,
          cacheInserted:
            (segmentPlan[segmentIndex].cacheInserted ?? 0) + cache.inserted,
          cacheUpdated:
            (segmentPlan[segmentIndex].cacheUpdated ?? 0) + cache.updated,
          status: "running",
          errorMessage: null,
        };
      }
    }
    const newUniqueCount = Math.max(0, snapshot.length - snapshotBefore);
    const scrapedNow = segmentPlan[segmentIndex]?.scrapedCount ?? 0;
    const zeroUniquePages =
      items.length > 0 && newUniqueCount === 0
        ? (segmentPlan[segmentIndex]?.zeroUniquePages ?? 0) + 1
        : 0;
    if (segmentPlan[segmentIndex]) {
      segmentPlan[segmentIndex] = {
        ...segmentPlan[segmentIndex],
        zeroUniquePages,
      };
    }

    if (globalCap != null && snapshot.length >= globalCap) {
      if (segmentPlan[segmentIndex]) {
        segmentPlan[segmentIndex] = {
          ...segmentPlan[segmentIndex],
          status: "succeeded",
          errorMessage: null,
        };
      }
      return finalizeNow();
    }

    const scrapedCapAfter = segmentScrapedCap({
      searchTotalCount: segmentPlan[segmentIndex]?.searchTotalCount,
      pageTarget,
      importAll,
    });
    const providerCursor = nextCursorFromSearch(res.data);
    const stalledCursor = Boolean(
      providerCursor && cursor && providerCursor === cursor
    );
    const moreRemain = scrapedNow < scrapedCapAfter;
    const nextCursor =
      moreRemain && items.length > 0
        ? nextUnipileUrlSearchCursor({
            accountId,
            url: searchUrl,
            start: scrapedNow,
            limit: UNIPILE_PAGE_SIZE,
            providerCursor,
          })
        : providerCursor;
    const segmentDone = shouldFinishUnipileSegment({
      scrapedCount: scrapedNow,
      scrapedCap: scrapedCapAfter,
      nextCursor,
      stalledCursor,
      itemsLength: items.length,
      newUniqueCount,
      // The catch-up step starts on people the splits already found, so
      // pages of repeats are expected; run it to its cap.
      duplicatePages: current?.catchUp ? 0 : zeroUniquePages,
    });

    if (segmentDone) {
      if (segmentPlan[segmentIndex]) {
        segmentPlan[segmentIndex] = {
          ...segmentPlan[segmentIndex],
          status: "succeeded",
          errorMessage: null,
        };
      }
      const advanced = advanceSegment(segmentPlan, segmentIndex);
      if (!advanced) {
        return finalizeJob(job, {
          snapshot,
          cacheInserted,
          cacheUpdated,
          cacheSkipped,
          segmentPlan,
          segmentIndex,
        });
      }
      segmentPlan = advanced.plan;
      segmentIndex = advanced.index;
      cursor = null;
      await persistProgress(job, {
        snapshot,
        cursor: null,
        cacheInserted,
        cacheUpdated,
        cacheSkipped,
        segmentPlan,
        segmentIndex,
        done: false,
      });
      continue;
    }

    cursor = nextCursor;
    await persistProgress(job, {
      snapshot,
      cursor,
      cacheInserted,
      cacheUpdated,
      cacheSkipped,
      segmentPlan,
      segmentIndex,
      done: false,
      reload: false,
    });
  }

  return persistProgress(job, {
    snapshot,
    cursor,
    cacheInserted,
    cacheUpdated,
    cacheSkipped,
    segmentPlan,
    segmentIndex,
    done: false,
  });
}

function advanceSegment(
  plan: SalesNavImportSegmentPlan[],
  index: number
): { plan: SalesNavImportSegmentPlan[]; index: number } | null {
  const nextIndex = index + 1;
  if (nextIndex >= plan.length) return null;
  const nextPlan = plan.map((seg, idx) =>
    idx === nextIndex ? { ...seg, status: "running" as const, errorMessage: null } : seg
  );
  return { plan: nextPlan, index: nextIndex };
}

async function persistProgress(
  job: SalesNavImportJobRow,
  opts: {
    snapshot: ReturnType<typeof toSalesNavImportLeadSnapshot>[];
    cursor: string | null;
    cacheInserted: number;
    cacheUpdated: number;
    cacheSkipped: number;
    segmentPlan: SalesNavImportSegmentPlan[];
    segmentIndex: number;
    done: boolean;
    reload?: boolean;
  }
): Promise<SalesNavImportJobRow> {
  const saveProgress = () =>
    supabaseAdmin
      .from("sales_nav_import_runs")
      .update({
        status: opts.done ? "succeeded" : "running",
        unipile_cursor: opts.cursor,
        scraped_count: opts.snapshot.length,
        progress_count: opts.snapshot.length,
        cache_inserted: opts.cacheInserted,
        cache_updated: opts.cacheUpdated,
        cache_skipped: opts.cacheSkipped,
        lead_snapshot: opts.snapshot,
        segment_plan: opts.segmentPlan.length ? opts.segmentPlan : job.segment_plan,
        segment_index: opts.segmentIndex,
        segmented: opts.segmentPlan.length > 1,
        segment_total: opts.segmentPlan.length || job.segment_total,
        error_message: null,
        ...(opts.done
          ? {
              finished_at: new Date().toISOString(),
              duration_ms: Number.isFinite(
                Date.parse(job.started_at || job.created_at)
              )
                ? Math.max(
                    0,
                    Date.now() - Date.parse(job.started_at || job.created_at)
                  )
                : null,
            }
          : {}),
      })
      .eq("id", job.id)
      .in("status", ["pending", "running"]);

  let { error } = await saveProgress();
  if (error && isStatementTimeout(error)) {
    await sleep(1_000);
    ({ error } = await saveProgress());
  }
  if (error && isStatementTimeout(error)) {
    // The snapshot grows to several MB, so a busy database can time this
    // save out. Keep the job running: the next save (or the next tick,
    // from the last saved cursor) catches up, and cache writes dedupe.
    console.error("sales nav import progress save timed out:", job.id);
    return job;
  }
  if (error) {
    return markFailed(job, error.message, opts.snapshot);
  }

  /** Only write people into pool/list tabs when the job finishes — mid-run
   * flushes were slow and made the Pool UI flicker if it reloaded. */
  if (opts.done) {
    // Cancelled while this last step ran: don't save it after all.
    const { data: now } = await supabaseAdmin.from("sales_nav_import_runs").select("status").eq("id", job.id).maybeSingle();
    if (now?.status === "failed") return (await loadImportJob(job.id)) ?? job;
    try {
      await saveFoundPeople(job, opts.snapshot);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not add imported people to the pool.";
      return markFailed(job, message);
    }
  }

  if (opts.reload === false) return job;
  return (await loadImportJob(job.id)) ?? job;
}

async function finalizeJob(
  job: SalesNavImportJobRow,
  opts: {
    snapshot: ReturnType<typeof toSalesNavImportLeadSnapshot>[];
    cacheInserted: number;
    cacheUpdated: number;
    cacheSkipped: number;
    segmentPlan: SalesNavImportSegmentPlan[];
    segmentIndex: number;
  }
): Promise<SalesNavImportJobRow> {
  return persistProgress(job, {
    ...opts,
    cursor: null,
    done: true,
  });
}
