import {
  getUnipileAccount,
  isUnipileAccountNotFound,
  UNIPILE_LINKEDIN_RECONNECT_ERROR,
} from "@/lib/unipile/client";
import { getOkLinkedInAccount } from "@/lib/unipile/outreachAccounts";

export const CONNECT_LINKEDIN_SALES_NAV_ERROR =
  "Connect LinkedIn first. The connected account needs Sales Navigator.";

/** Zander Demo: holds Zander's own LinkedIn with Sales Navigator (21 Nov). */
export const BCA_SALES_NAV_PROFILE_ID = "5cb89c87-88a9-4cfc-9f95-9591f74f8529";

/** Live LinkedIn Unipile account id, or throw a coach-facing error. */
export async function requireLiveLinkedInUnipileAccount(
  coachId: string
): Promise<string> {
  const account = await getOkLinkedInAccount(coachId);
  const accountId = account?.unipile_account_id?.trim() || "";
  if (!accountId) {
    throw new Error(CONNECT_LINKEDIN_SALES_NAV_ERROR);
  }
  const live = await getUnipileAccount(accountId);
  if (!live.ok) {
    throw new Error(
      isUnipileAccountNotFound(live)
        ? UNIPILE_LINKEDIN_RECONNECT_ERROR
        : live.error || CONNECT_LINKEDIN_SALES_NAV_ERROR
    );
  }
  return accountId;
}

/** The coach's live LinkedIn account when it has Sales Navigator, else null. */
export async function ownSalesNavAccount(coachId: string): Promise<string | null> {
  const account = await getOkLinkedInAccount(coachId).catch(() => null);
  const accountId = account?.unipile_account_id?.trim() || "";
  if (!accountId) return null;
  const live = await getUnipileAccount(accountId);
  if (!live.ok) return null;
  const features = (live.data as { connection_params?: { im?: { premiumFeatures?: unknown } } } | undefined)
    ?.connection_params?.im?.premiumFeatures;
  return !Array.isArray(features) || features.map(String).includes("sales_navigator") ? accountId : null;
}

/**
 * The LinkedIn account a Sales Navigator search runs on (29 Nov): the coach's
 * own when it has Sales Navigator; otherwise, only when BCA started it,
 * Zander's (borrowed: 2nd and 3rd connections are then his, not the coach's).
 * Coach-started searches never borrow, so they can't use up his allowance.
 */
export async function salesNavSearchAccount(
  coachId: string,
  opts: { allowBca: boolean }
): Promise<{ accountId: string; borrowed: boolean }> {
  const own = await ownSalesNavAccount(coachId);
  if (own) return { accountId: own, borrowed: false };
  if (opts.allowBca && coachId !== BCA_SALES_NAV_PROFILE_ID) {
    const bca = await ownSalesNavAccount(BCA_SALES_NAV_PROFILE_ID);
    if (bca) return { accountId: bca, borrowed: true };
  }
  // Same errors as before: connect, reconnect, or Sales Navigator needed.
  const accountId = await requireLiveLinkedInUnipileAccount(coachId);
  return { accountId, borrowed: false };
}
