import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getUnipileAccount, isUnipileAccountNotFound } from "@/lib/unipile/client";
import { listOutreachAccounts } from "@/lib/unipile/outreachAccounts";
import { normalizeUnipileProvider } from "@/lib/unipile/providers";

/**
 * What the coach's LinkedIn needs before BCA can build their lists and run
 * their campaigns (20 Nov): "ok", "connect", "reconnect", or "sales_navigator"
 * (connected, but Sales Navigator searches are refused without it).
 */
export type LinkedInSetupState = "ok" | "connect" | "reconnect" | "sales_navigator";

export async function linkedInSetupState(coachId: string): Promise<LinkedInSetupState> {
  const rows = (await listOutreachAccounts(coachId)).filter(
    (row) => normalizeUnipileProvider(row.provider) === "LINKEDIN" && row.unipile_account_id?.trim()
  );
  const status = (s: string | null | undefined) => (s || "").toUpperCase();
  const connected = rows.find((row) => status(row.status) === "OK");
  if (!connected) {
    // A half-finished connect (CONNECTING) just needs connecting again; anything else lost its login.
    return rows.some((row) => status(row.status) !== "CONNECTING") ? "reconnect" : "connect";
  }
  const seen = await askSalesNavigator(connected.unipile_account_id.trim());
  return seen === "gone" ? "reconnect" : seen === "no" ? "sales_navigator" : "ok";
}

/** Ask Unipile whether this LinkedIn account has Sales Navigator. "unknown" when it can't say. */
async function askSalesNavigator(accountId: string): Promise<"yes" | "no" | "unknown" | "gone"> {
  const live = await getUnipileAccount(accountId);
  if (!live.ok) return isUnipileAccountNotFound(live) ? "gone" : "unknown";
  const features = (live.data as { connection_params?: { im?: { premiumFeatures?: unknown } } } | undefined)?.connection_params?.im
    ?.premiumFeatures;
  if (!Array.isArray(features)) return "unknown";
  return features.map(String).includes("sales_navigator") ? "yes" : "no";
}

/** Once we've seen Sales Navigator, don't ask again for a week: free months run out, so it isn't kept for ever. */
const SEEN_FOR_MS = 7 * 86_400_000;

/**
 * Who has Sales Navigator, for the Launch view (7 Dec). Coaches we've seen it
 * on in the last week aren't asked about; the rest are asked every time, so a
 * coach who has just bought it shows straight away. Null when we can't tell.
 */
export async function salesNavigatorFor(coachIds: string[]): Promise<Map<string, boolean | null>> {
  const out = new Map<string, boolean | null>();
  if (!coachIds.length) return out;
  const { data, error } = await supabaseAdmin
    .from("linkedin_outreach_accounts")
    .select("id, coach_id, unipile_account_id, provider, status, sales_navigator_seen_at")
    .in("coach_id", coachIds)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const accounts = new Map<string, { id: string; accountId: string; seenAt: string | null }>();
  for (const row of data ?? []) {
    const accountId = row.unipile_account_id?.trim();
    if (!accountId || accounts.has(row.coach_id)) continue;
    if (normalizeUnipileProvider(row.provider) !== "LINKEDIN" || (row.status || "").toUpperCase() !== "OK") continue;
    accounts.set(row.coach_id, { id: row.id, accountId, seenAt: row.sales_navigator_seen_at });
  }
  await Promise.all(
    [...accounts].map(async ([coachId, account]) => {
      if (account.seenAt && Date.now() - Date.parse(account.seenAt) < SEEN_FOR_MS) {
        out.set(coachId, true);
        return;
      }
      const seen = await askSalesNavigator(account.accountId).catch(() => null);
      // "unknown" shows as fine, as on the coach's own checklist, but only a real yes is remembered.
      out.set(coachId, seen === "yes" || seen === "unknown" ? true : seen === "no" ? false : null);
      if (seen !== "yes") return;
      const { error: saveError } = await supabaseAdmin
        .from("linkedin_outreach_accounts")
        .update({ sales_navigator_seen_at: new Date().toISOString() })
        .eq("id", account.id);
      if (saveError) console.error("sales navigator seen:", saveError.message);
    })
  );
  return out;
}
