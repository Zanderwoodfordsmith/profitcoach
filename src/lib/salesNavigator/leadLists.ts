import { getOkLinkedInAccount } from "@/lib/unipile/outreachAccounts";
import { v2LeadLists } from "@/lib/unipile/v2/api";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";

export type SalesNavLeadList = { id: string; name: string; count: number | null };

/** The coach's own Sales Navigator lead lists. Null when their LinkedIn is still on v1, which can't see them. */
export async function coachLeadLists(coachId: string): Promise<SalesNavLeadList[] | null> {
  const accountId = (await getOkLinkedInAccount(coachId))?.unipile_account_id?.trim();
  if (!isUnipileV2AccountId(accountId)) return null;
  const res = await v2LeadLists(accountId!);
  return res.data ?? [];
}
