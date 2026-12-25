import { SALES_NAV_MAX_TAKE_PAGES } from "@/lib/apify/salesNavigatorTypes";
import {
  createCoachAudienceList,
  defaultPoolImportListName,
  ensureCoachPool,
  MAX_LIST_ITEMS_TOTAL,
} from "@/lib/leadLists/audienceLists";
import {
  prepareSalesNavImportUrl,
  salesNavLeadListId,
  SalesNavImportRejectedError,
} from "@/lib/salesNavigator/classifySalesNavUrl";
import { coachLeadLists } from "@/lib/salesNavigator/leadLists";
import { ownedImportList } from "@/lib/leadLists/importIntoList";
import { currentSalesNavImport, type CurrentSalesNavImport } from "@/lib/salesNavigator/importJob";
import { aiSalesNavImportListName } from "@/lib/salesNavigator/importListName";
import { logRejectedSalesNavImport } from "@/lib/salesNavigator/logImportRun";
import {
  parseSalesNavPoolLimit,
  requestedTakePagesFromTargetCount,
} from "@/lib/salesNavigator/importSizing";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { listSavedPeopleSearches } from "@/lib/unipile/client";
import { requireLiveLinkedInUnipileAccount } from "@/lib/unipile/linkedinSearchAccount";
import { createUnipileSalesNavImportJob } from "@/lib/unipile/salesNavImportJob";

/**
 * Sales Navigator pool import, shared by the import route and the AI agent.
 * Always creates a named audience list for the batch.
 */

export type SalesNavImportRequest = {
  salesNavUrl?: string;
  name?: string;
  /** One of the pool size options; anything else imports everything. */
  poolLimit?: number;
  saveListName?: string;
  /** Fill this list the coach already has open, instead of making a new one. */
  saveListId?: string;
  /** What to do when another import is going. Left out: SalesNavImportBusyError, so we can ask. */
  ifRunning?: "queue" | "stop";
};

/** Another import is going and nobody has said whether to wait for it or cancel it. */
export class SalesNavImportBusyError extends Error {
  constructor(readonly current: CurrentSalesNavImport) {
    super(`${current.name ? `"${current.name}"` : "Another import"} is still importing. Wait for it to finish, or cancel it first.`);
    this.name = "SalesNavImportBusyError";
  }
}

/**
 * Whether a saved people search is on the coach's connected LinkedIn
 * account, and its name there. Null when LinkedIn doesn't answer.
 */
async function findCoachSavedSearch(
  coachId: string,
  savedSearchId: string
): Promise<{ found: boolean; title: string | null } | null> {
  const accountId = await requireLiveLinkedInUnipileAccount(coachId);
  const res = await listSavedPeopleSearches(accountId, 15_000);
  if (!res.ok) return null;
  const hit = (res.data?.items ?? []).find(
    (item) => String(item.id ?? "") === savedSearchId
  );
  return { found: Boolean(hit), title: hit?.title?.trim() || null };
}

export async function startSalesNavImport(
  coachId: string,
  input: SalesNavImportRequest,
  /** BCA started it (Launch, an admin on the coach's page): may borrow Zander's Sales Navigator. */
  opts: { allowBca?: boolean } = {}
) {
  const pasted = input.salesNavUrl?.trim() || "";
  const leadLists = salesNavLeadListId(pasted) ? await coachLeadLists(coachId) : null;
  const prepared = prepareSalesNavImportUrl(pasted, { leadLists: leadLists !== null });
  const salesNavUrl = prepared.url;
  const classified = prepared.classified;
  if (classified.kind === "rejected") {
    await logRejectedSalesNavImport({
      coachId,
      salesNavUrl,
      reason: classified.reason,
      message: classified.message,
    });
    throw new SalesNavImportRejectedError(
      classified.message,
      classified.reason,
      classified.support
    );
  }

  if (!input.ifRunning) {
    const current = await currentSalesNavImport(coachId);
    if (current) throw new SalesNavImportBusyError(current);
  }

  // A saved search only opens on the LinkedIn account that saved it. Check
  // before making a list, and use its own name for the list.
  let suggestedName: string | null = null;
  if (classified.kind === "saved_people") {
    const saved = await findCoachSavedSearch(coachId, classified.id);
    if (saved && !saved.found) {
      const message =
        "That saved search was saved on a different LinkedIn account, so it won’t open on yours. Open it in Sales Navigator on the account that saved it, change any filter so the address shows query=, then copy the address and paste it here.";
      await logRejectedSalesNavImport({
        coachId,
        salesNavUrl,
        reason: "saved_search_other_account",
        message,
      });
      throw new SalesNavImportRejectedError(
        message,
        "saved_search_other_account",
        false
      );
    }
    suggestedName = saved?.title ?? null;
  } else if (classified.kind === "lead_list") {
    suggestedName = leadLists?.find((list) => list.id === classified.id)?.name ?? null;
  } else if (
    !input.saveListName?.trim() &&
    !input.saveListId &&
    (classified.kind === "query" || classified.kind === "passthrough")
  ) {
    suggestedName = await aiSalesNavImportListName(salesNavUrl);
  }

  const pool = await ensureCoachPool(coachId);
  const poolLimit = parseSalesNavPoolLimit(input.poolLimit);
  const saveListName =
    input.saveListName?.trim() ||
    suggestedName ||
    defaultPoolImportListName("sales_nav");
  const intoList = await ownedImportList(coachId, input.saveListId);
  const saveList =
    intoList ??
    (await createCoachAudienceList({
      coachId,
      name: saveListName,
      source: "sales_nav",
      filters: {
        from_pool_import: true,
        pool_limit: poolLimit,
        list_cap: MAX_LIST_ITEMS_TOTAL,
      },
    }));
  try {
    const job = await createUnipileSalesNavImportJob({
      coachId,
      salesNavUrl,
      name: input.name?.trim() || saveList.name,
      takePages: poolLimit
        ? requestedTakePagesFromTargetCount(poolLimit)
        : SALES_NAV_MAX_TAKE_PAGES,
      listId: pool.id,
      saveListId: saveList.id,
      allowBca: opts.allowBca,
      ifRunning: input.ifRunning ?? "queue",
    });
    return { job, poolId: pool.id, saveList };
  } catch (err) {
    // Only remove a list this import made, never the coach's own.
    if (!intoList) {
      await supabaseAdmin
        .from("coach_lead_lists")
        .delete()
        .eq("id", saveList.id)
        .eq("coach_id", coachId);
    }
    if (err instanceof SalesNavImportRejectedError) {
      await logRejectedSalesNavImport({
        coachId,
        salesNavUrl,
        reason: err.reason,
        message: err.message,
      });
    }
    throw err;
  }
}
