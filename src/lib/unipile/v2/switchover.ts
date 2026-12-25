/**
 * Keeping history straight for an account that moved from v1 to v2. The same
 * message has a different id on each, so ids alone can't tell it is held.
 */

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";

/** Messages can arrive on v1 a little before the switch and on v2 a little after. */
const OVERLAP_MS = 60 * 60 * 1000;
/** The two copies of one message carry nearly the same time. */
const SAME_MESSAGE_MS = 2 * 60 * 1000;
const CACHE_MS = 60 * 1000;

const V1_ID = /^[\w-]{22}$/;

const cache = new Map<string, { at: number; value: number | null }>();

/** When the app moved this account to v2, in ms. Null when it never moved. */
export async function v2SwitchedAt(accountId: string): Promise<number | null> {
  if (!isUnipileV2AccountId(accountId)) return null;
  const held = cache.get(accountId);
  if (held && Date.now() - held.at < CACHE_MS) return held.value;
  let value: number | null = null;
  for (const table of [
    "linkedin_outreach_accounts",
    "platform_unipile_accounts",
    "support_whatsapp_lines",
  ] as const) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("v2_switched_at")
      .eq("unipile_account_id", accountId)
      .maybeSingle();
    if (error) throw new Error(`v2 switch time: ${error.message}`);
    if (!data) continue;
    value = data.v2_switched_at ? Date.parse(String(data.v2_switched_at)) : null;
    break;
  }
  cache.set(accountId, { at: Date.now(), value });
  return value;
}

export type MessageKey = { direction: "inbound" | "outbound"; text: string; at: number };
export type HeldMessage = MessageKey & { unipileId: string | null };

const plain = (text: string) => text.replace(/\s+/g, " ").trim();

/** v1 brought this one in already (or v1 sent it and never got an id back). */
export function isAlreadyHeld(message: MessageKey, held: HeldMessage[]): boolean {
  return held.some(
    (h) =>
      (!h.unipileId || V1_ID.test(h.unipileId)) &&
      h.direction === message.direction &&
      plain(h.text) === plain(message.text) &&
      Math.abs(h.at - message.at) <= SAME_MESSAGE_MS
  );
}

/** The oldest message worth taking from v2: older ones came in on v1. */
export const takeFrom = (switchedAt: number) => switchedAt - OVERLAP_MS;

/** Leaves out what v1 already brought into this conversation. */
export async function onlyNewSinceSwitch<T>(input: {
  items: T[];
  key: (item: T) => MessageKey;
  switchedAt: number;
  conversationId: string | null;
}): Promise<T[]> {
  const from = takeFrom(input.switchedAt);
  const fresh = input.items.filter((item) => !(input.key(item).at < from));
  if (!fresh.length || !input.conversationId) return fresh;
  const { data, error } = await supabaseAdmin
    .from("messaging_messages")
    .select("direction, body_text, created_at, unipile_message_id")
    .eq("conversation_id", input.conversationId)
    .gte("created_at", new Date(from - SAME_MESSAGE_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`held messages: ${error.message}`);
  const held: HeldMessage[] = (data ?? []).map((row) => ({
    direction: row.direction as HeldMessage["direction"],
    text: String(row.body_text ?? ""),
    at: Date.parse(String(row.created_at)),
    unipileId: (row.unipile_message_id as string | null) ?? null,
  }));
  return fresh.filter((item) => !isAlreadyHeld(input.key(item), held));
}

/** The id to thread an email reply on: v2 uses the mailbox's own id for it. */
export function emailReplyId(
  accountId: string,
  parent: { unipile_message_id?: unknown; metadata?: unknown } | null | undefined
): string | undefined {
  const stored = String(parent?.unipile_message_id ?? "").trim();
  const own = String((parent?.metadata as { provider_id?: unknown } | null)?.provider_id ?? "").trim();
  return (isUnipileV2AccountId(accountId) ? own || stored : stored || own) || undefined;
}
