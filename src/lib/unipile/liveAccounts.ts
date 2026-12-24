import {
  listUnipileAccounts,
  type UnipileAccount,
  type UnipileResult,
} from "@/lib/unipile/client";
import { v2ListAccounts } from "@/lib/unipile/v2/api";
import { isUnipileV2AccountId, isUnipileV2Configured } from "@/lib/unipile/v2/http";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type Listed = UnipileAccount & { metadata?: { v1_account_id?: string | null } | null };

const copiedFrom = (account: Listed) => account.metadata?.v1_account_id?.trim() || null;

/**
 * Moving to v2 copies an account and leaves both signed in. Show the one the
 * app uses and hide its twin, or a coach would seem to have two LinkedIns.
 */
export function withoutTwins(v1: Listed[], v2: Listed[], inUse: Set<string>): Listed[] {
  const switched = new Set(
    v2.filter((a) => inUse.has(a.id)).flatMap((a) => copiedFrom(a) ?? [])
  );
  return [
    ...v1.filter((a) => !switched.has(a.id)),
    ...v2.filter((a) => !copiedFrom(a) || inUse.has(a.id)),
  ];
}

/** The v2 account ids our own records point at. */
async function v2IdsInUse(): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const table of [
    "linkedin_outreach_accounts",
    "platform_unipile_accounts",
    "support_whatsapp_lines",
  ] as const) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("unipile_account_id")
      .like("unipile_account_id", "acc\\_%");
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const id = String(row.unipile_account_id ?? "");
      if (isUnipileV2AccountId(id)) ids.add(id);
    }
  }
  return ids;
}

/** Every connected account, on either version, each one once. */
export async function listLiveUnipileAccounts(): Promise<
  UnipileResult<{ object?: string; items?: UnipileAccount[] }>
> {
  const v1 = await listUnipileAccounts();
  if (!v1.ok || !isUnipileV2Configured()) return v1;
  const v2 = await v2ListAccounts();
  // Without the v2 list we can't tell which v1 accounts have moved.
  if (!v2.ok) return { ok: false, status: v2.status, error: v2.error, raw: v2.raw };
  return {
    ...v1,
    data: {
      items: withoutTwins(
        (v1.data?.items ?? []) as Listed[],
        (v2.data?.items ?? []) as Listed[],
        await v2IdsInUse()
      ),
    },
  };
}
