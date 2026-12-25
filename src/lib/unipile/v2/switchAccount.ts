/**
 * Moves one connected account between Unipile v1 and v2. Planning only reads;
 * nothing is written until applySwitch, which does it all in one database step.
 *
 * v1 gave chats, messages and emails ids of its own and kept the provider's as
 * `provider_id`; v2 uses the provider's, with the inbox in front for LinkedIn
 * chats. So v1's own lists pair the two up.
 */

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  findUnipileChatWithUser,
  getUnipileAccount,
  getUnipileChat,
  getUnipileEmail,
  getUnipileOwnProfile,
  listSentInvitations,
  listUnipileChatMessages,
  listUnipileChats,
  listUnipileEmails,
  type UnipileResult,
} from "@/lib/unipile/client";
import { listUnipileCalendars } from "@/lib/unipile/calendars";
import { isMailingProvider, normalizeUnipileProvider } from "@/lib/unipile/providers";
import { v2GetAccount } from "@/lib/unipile/v2/api";
import { isUnipileV2AccountId, v2OurId } from "@/lib/unipile/v2/http";

type Rec = Record<string, unknown>;
type Ids = Record<string, string>;
type NamedId = { id: string; name: string };

export type AccountInUse = {
  accountId: string;
  provider: string;
  status: string;
  owner: string;
  coachId: string | null;
  isSupportMailbox: boolean;
  isSupportLine: boolean;
  switchedAt: string | null;
};

export type SwitchPlan = {
  from: string;
  to: string;
  account: AccountInUse;
  chats: Ids;
  emails: Ids;
  messages: Ids;
  invites: Ids;
  calendars: Ids;
  /** Any of these means it isn't safe to switch this account yet. */
  stop: string[];
  notes: string[];
};

const PAGE = 1000;
const CHECKED_CHATS = 5;
/** Chats v1 no longer lists are looked up one by one: only so many of them. */
const MAX_LOOKUPS = 100;

const V1_ID = /^[\w-]{22}$/;
export const isV1Id = (id: unknown): id is string => typeof id === "string" && V1_ID.test(id);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function must<T>(what: string, res: UnipileResult<T>): T {
  if (!res.ok || res.data == null) {
    throw new Error(`${what}: ${res.error ?? `HTTP ${res.status}`}`);
  }
  return res.data;
}

/** Reads a whole table query, 1,000 rows at a time. */
async function allRows<T = Rec>(
  what: string,
  query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(`${what}: ${error.message}`);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Every page of a Unipile list, until `enough` says the rest isn't needed. */
async function allItems(
  what: string,
  page: (cursor: string | null) => Promise<UnipileResult<{ items?: Rec[]; cursor?: string | null }>>,
  enough: (items: Rec[]) => boolean = () => false
): Promise<Rec[]> {
  const items: Rec[] = [];
  let cursor: string | null = null;
  for (let n = 0; n < 60; n += 1) {
    const data: { items?: Rec[]; cursor?: string | null } = must(what, await page(cursor));
    items.push(...(data.items ?? []));
    cursor = data.cursor ?? null;
    if (!cursor || !data.items?.length || enough(items)) return items;
  }
  return items;
}

/** Everything the app uses, whichever version it is on. */
export async function accountsInUse(): Promise<AccountInUse[]> {
  const [coach, platform, lines] = await Promise.all([
    allRows("accounts", (a, b) =>
      supabaseAdmin
        .from("linkedin_outreach_accounts")
        .select("unipile_account_id, provider, status, coach_id, v2_switched_at")
        .order("created_at")
        .range(a, b)
    ),
    allRows("platform accounts", (a, b) =>
      supabaseAdmin
        .from("platform_unipile_accounts")
        .select("unipile_account_id, provider, status, purpose, v2_switched_at")
        .range(a, b)
    ),
    allRows("support lines", (a, b) =>
      supabaseAdmin
        .from("support_whatsapp_lines")
        .select("unipile_account_id, status, display_name, v2_switched_at")
        .range(a, b)
    ),
  ]);
  const coachIds = [...new Set(coach.map((r) => String(r.coach_id)))];
  const { data: people, error } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name")
    .in("id", coachIds);
  if (error) throw new Error(`coaches: ${error.message}`);
  const names = new Map((people ?? []).map((p) => [String(p.id), text(p.full_name)]));
  const base = (r: Rec, provider: unknown) => ({
    accountId: text(r.unipile_account_id),
    provider: normalizeUnipileProvider(text(provider)),
    status: text(r.status),
    switchedAt: text(r.v2_switched_at) || null,
    coachId: null,
    isSupportMailbox: false,
    isSupportLine: false,
  });
  return [
    ...coach.map((r) => ({
      ...base(r, r.provider),
      owner: names.get(String(r.coach_id)) || String(r.coach_id),
      coachId: String(r.coach_id),
    })),
    ...platform.map((r) => ({
      ...base(r, r.provider),
      owner: `BCA ${text(r.purpose)}`,
      isSupportMailbox: r.purpose === "support",
    })),
    ...lines.map((r) => ({
      ...base(r, "WHATSAPP"),
      owner: `BCA Support line ${text(r.display_name)}`.trim(),
      isSupportLine: true,
    })),
  ].filter((a) => a.accountId);
}

/**
 * What v2 puts before a LinkedIn id: the inbox it sits in. Its guide says the ids
 * are v1's `provider_id` as they are; its answers say otherwise (24 Dec 2026).
 */
export function linkedInBox(chat: Rec): string | null {
  const folders = Array.isArray(chat.folder) ? chat.folder.map(text) : [];
  if (folders.includes("INBOX_LINKEDIN_CLASSIC")) return "CLASSIC_";
  if (folders.includes("INBOX_LINKEDIN_SALES_NAVIGATOR")) return "SALES_NAVIGATOR_";
  const page = text(chat.mailbox_id);
  if (folders.includes("INBOX_LINKEDIN_ORGANIZATION") && page) return `COMPANY_${page}_`;
  return null;
}

/** The id we keep for a v1 chat once its account is on v2. */
export function chatIdOnV2(chat: Rec, provider: string, v2Account: string): string {
  const own = text(chat.provider_id);
  const box = provider === "LINKEDIN" ? linkedInBox(chat) : "";
  return (own && box !== null && v2OurId(v2Account, `${box}${own}`)) || "";
}

/** v1's id and v2's id for each thing in a v1 list, as old → new. */
export function pairIds(
  items: Rec[],
  toV2: boolean,
  idOnV2: (item: Rec) => string = (item) => text(item.provider_id)
): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const item of items) {
    const v1 = text(item.id);
    const own = idOnV2(item);
    if (v1 && own) pairs.set(toV2 ? v1 : own, toV2 ? own : v1);
  }
  return pairs;
}

/** The needed ids that have a match. Two landing on one id would lose a chat, so only the first does. */
export function matchIds(
  needed: string[],
  pairs: Map<string, string>
): { ids: Ids; missing: string[]; doubled: string[] } {
  const ids: Ids = {};
  const missing: string[] = [];
  const doubled: string[] = [];
  const taken = new Set<string>();
  for (const old of new Set(needed)) {
    const next = pairs.get(old);
    if (!next) missing.push(old);
    else if (taken.has(next)) doubled.push(old);
    else {
      taken.add(next);
      ids[old] = next;
    }
  }
  return { ids, missing, doubled };
}

type Chat = { id: string; personId: string | null };

/** Chat ids we hold for this account, newest first. */
async function heldChats(account: AccountInUse, toV2: boolean): Promise<Chat[]> {
  const onOldVersion = (id: unknown) => (toV2 ? isV1Id(id) : Boolean(text(id)) && !isV1Id(id));
  if (account.isSupportLine) {
    const rows = await allRows("support chats", (a, b) =>
      supabaseAdmin
        .from("support_whatsapp_chats")
        .select("unipile_chat_id, support_whatsapp_lines!inner(unipile_account_id)")
        .eq("support_whatsapp_lines.unipile_account_id", account.accountId)
        .range(a, b)
    );
    return rows
      .filter((r) => onOldVersion(r.unipile_chat_id))
      .map((r) => ({ id: text(r.unipile_chat_id), personId: null }));
  }
  if (!account.coachId || isMailingProvider(account.provider)) return [];
  const conversations = await allRows("conversations", (a, b) =>
    supabaseAdmin
      .from("messaging_conversations")
      .select("unipile_chat_id, unipile_account_id, prospect_linkedin_provider_id")
      .eq("coach_id", account.coachId)
      .not("unipile_chat_id", "is", null)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("id")
      .range(a, b)
  );
  const held = conversations
    .filter((r) => r.unipile_account_id === account.accountId && onOldVersion(r.unipile_chat_id))
    .map((r) => ({
      id: text(r.unipile_chat_id),
      personId: text(r.prospect_linkedin_provider_id) || null,
    }));
  if (account.provider !== "LINKEDIN") return held;

  // Campaign people carry a chat id too, sometimes for a chat no longer in the inbox.
  const known = new Set(conversations.map((r) => text(r.unipile_chat_id)));
  const leads = await allRows("campaign people", (a, b) =>
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("unipile_chat_id, linkedin_provider_id, inmail:metadata->>open_profile_chat_id")
      .eq("coach_id", account.coachId)
      .or("unipile_chat_id.not.is.null,metadata->>open_profile_chat_id.not.is.null")
      .order("id")
      .range(a, b)
  );
  for (const lead of leads) {
    for (const id of [text(lead.unipile_chat_id), text(lead.inmail)]) {
      if (!onOldVersion(id) || known.has(id)) continue;
      known.add(id);
      held.push({ id, personId: text(lead.linkedin_provider_id) || null });
    }
  }
  return held;
}

async function planChats(plan: SwitchPlan, v1Account: string, toV2: boolean, justScanned: boolean) {
  const held = await heldChats(plan.account, toV2);
  if (!held.length) return;
  const wanted = new Set(held.map((c) => c.id));
  const idOnV2 = (chat: Rec) => chatIdOnV2(chat, plan.account.provider, toV2 ? plan.to : plan.from);
  let pairs = new Map<string, string>();
  await allItems(
    "v1 chats",
    (cursor) => listUnipileChats({ account_id: v1Account, limit: 250, cursor, timeoutMs: 30_000 }),
    (items) => {
      pairs = pairIds(items, toV2, idOnV2);
      return [...wanted].every((id) => pairs.has(id));
    }
  );
  const person = new Map(held.map((c) => [c.id, c.personId]));
  let { missing } = matchIds([...wanted], pairs);
  for (const id of missing.slice(0, MAX_LOOKUPS)) {
    if (toV2) {
      const chat = await getUnipileChat(v1Account, id);
      const own = chat.ok ? idOnV2(chat.data as Rec) : "";
      if (own) {
        pairs.set(id, own);
        continue;
      }
    }
    // Gone from the list, but LinkedIn still knows which chat is with this person.
    const who = person.get(id);
    if (!who || plan.account.provider !== "LINKEDIN") continue;
    const found = await findUnipileChatWithUser({ account_id: plan.to, provider_id: who });
    if (found.ok && found.data) pairs.set(id, found.data);
  }
  const matched = matchIds(held.map((c) => c.id), pairs);
  missing = matched.missing;
  plan.chats = matched.ids;
  if (missing.length) plan.notes.push(`${missing.length} of ${wanted.size} chats have no match and stay as they are`);
  if (matched.doubled.length) plan.notes.push(`${matched.doubled.length} chats are a second copy of another and stay as they are`);

  // A phone scanned a moment ago is still sending its chats over.
  if (justScanned) return;
  // Proof before anything is written: the newest chats open on the other side, with the same people.
  const sample = held.filter((c) => plan.chats[c.id]).slice(0, CHECKED_CHATS);
  let opened = 0;
  for (const chat of sample) {
    const got = await getUnipileChat(plan.to, plan.chats[chat.id]);
    const who = text((got.data as Rec | undefined)?.attendee_provider_id);
    if (!got.ok) plan.notes.push(`a chat did not open on the other version: ${got.error ?? got.status}`);
    else if (chat.personId && who && who !== chat.personId) plan.stop.push("a chat opened with a different person in it");
    else opened += 1;
  }
  if (sample.length && opened < Math.ceil(sample.length * 0.8)) {
    plan.stop.push(`only ${opened} of the ${sample.length} newest chats open on the other version`);
  }
}

/** Support tells old emails from new by id, so every one it holds must move with it. */
async function planSupportEmails(plan: SwitchPlan, v1Account: string, toV2: boolean) {
  const ids = new Set<string>();
  const add = (rows: Rec[], column: string) => {
    for (const row of rows) {
      const id = text(row[column]);
      if (id && isV1Id(id) === toV2) ids.add(id);
    }
  };
  for (const [table, column] of [
    ["community_feedback_reports", "unipile_email_id"],
    ["community_feedback_replies", "unipile_email_id"],
    ["support_mailbox_seen_emails", "email_id"],
  ] as const) {
    add(
      await allRows(table, (a, b) =>
        supabaseAdmin.from(table).select(column).not(column, "is", null).order(column).range(a, b)
      ),
      column
    );
  }
  if (!ids.size) return;
  const after = new Date(Date.now() - 45 * 86_400_000).toISOString();
  let pairs = new Map<string, string>();
  await allItems(
    "v1 emails",
    (cursor) =>
      listUnipileEmails({ account_id: v1Account, limit: 100, cursor, after, meta_only: true, timeoutMs: 30_000 }),
    (items) => {
      pairs = pairIds(items, toV2);
      return [...ids].every((id) => pairs.has(id));
    }
  );
  // The older ones, eight at a time.
  const rest = toV2 ? [...ids].filter((id) => !pairs.has(id)) : [];
  for (let i = 0; i < rest.length; i += 8) {
    await Promise.all(
      rest.slice(i, i + 8).map(async (id) => {
        const email = await getUnipileEmail(id, v1Account, { timeoutMs: 20_000 });
        const own = text(email.data?.provider_id);
        if (own) pairs.set(id, own);
      })
    );
  }
  const { ids: emails, missing } = matchIds([...ids], pairs);
  plan.emails = emails;
  if (!missing.length) return;
  // An unmatched recent one would come back in as a new ticket.
  const { data: recent, error } = await supabaseAdmin
    .from("support_mailbox_seen_emails")
    .select("email_id")
    .gte("seen_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .in("email_id", missing.slice(0, 200));
  if (error) throw new Error(`recent emails: ${error.message}`);
  plan.notes.push(`${missing.length} of ${ids.size} Support emails have no match`);
  if (toV2 && recent?.length) {
    plan.stop.push(`${recent.length} Support emails from this week have no match and would open new tickets`);
  }
}

async function planInvites(plan: SwitchPlan) {
  if (plan.account.provider !== "LINKEDIN") return;
  const sent = await allItems("sent invites", (cursor) =>
    listSentInvitations({ account_id: plan.to, limit: 100, cursor, timeoutMs: 30_000 }) as Promise<
      UnipileResult<{ items?: Rec[]; cursor?: string | null }>
    >
  );
  for (const invite of sent) {
    const who = text(invite.invited_user_id);
    if (who && text(invite.id)) plan.invites[who] = text(invite.id);
  }
}

/** Going back: what came in on v2 gets v1's ids, or v1 would bring it in again. */
async function planMessagesBack(plan: SwitchPlan, v1Account: string) {
  const { account } = plan;
  if (!account.coachId || !account.switchedAt) return;
  const since = new Date(Date.parse(account.switchedAt) - 3600_000).toISOString();
  const pairs = new Map<string, string>();
  if (isMailingProvider(account.provider)) {
    const emails = await allItems("v1 emails", (cursor) =>
      listUnipileEmails({ account_id: v1Account, limit: 100, cursor, after: since, meta_only: true, timeoutMs: 30_000 })
    );
    for (const [own, v1] of pairIds(emails, false)) pairs.set(own, v1);
  } else {
    const busy = await allRows("recent conversations", (a, b) =>
      supabaseAdmin
        .from("messaging_conversations")
        .select("unipile_chat_id")
        .eq("coach_id", account.coachId)
        .eq("unipile_account_id", account.accountId)
        .gte("last_message_at", since)
        .order("id")
        .range(a, b)
    );
    for (const row of busy) {
      const chat = plan.chats[text(row.unipile_chat_id)];
      if (!chat) continue;
      // A message carries the same words in front as its chat.
      const box = text(row.unipile_chat_id).match(/:((?:CLASSIC|SALES_NAVIGATOR|COMPANY_\d+)_)/)?.[1] ?? "";
      const idOnV2 = (m: Rec) => v2OurId(plan.from, `${box}${text(m.provider_id)}`) ?? "";
      const page = await listUnipileChatMessages({ account_id: v1Account, chat_id: chat, limit: 100, timeoutMs: 30_000 });
      if (page.ok) for (const [own, v1] of pairIds(page.data?.items ?? [], false, idOnV2)) pairs.set(own, v1);
    }
  }
  plan.messages = Object.fromEntries(pairs);
}

/** The LinkedIn person must be the same on both: campaigns match people by these ids. */
async function checkSamePerson(plan: SwitchPlan) {
  if (plan.account.provider !== "LINKEDIN") return;
  const [a, b] = await Promise.all([getUnipileOwnProfile(plan.from), getUnipileOwnProfile(plan.to)]);
  const from = text(a.data?.provider_id);
  const to = text(b.data?.provider_id);
  if (!to) plan.stop.push(`their profile does not open on the other version: ${b.error ?? b.status}`);
  else if (from && from !== to) plan.stop.push("LinkedIn ids are not the same on both versions");
  else if (!from) plan.notes.push("could not read their profile where it is now, to compare");
}

/** Outlook calendars have new ids on v2. The name finds them, when only one has it. */
export function pairCalendars(ids: string[], before: NamedId[], after: NamedId[]): { ids: Ids; lost: string[] } {
  const pairs: Ids = {};
  const lost: string[] = [];
  for (const id of new Set(ids)) {
    if (after.some((c) => c.id === id)) continue;
    const name = before.find((c) => c.id === id)?.name;
    const same = after.filter((c) => c.name === name);
    if (name && same.length === 1 && before.filter((c) => c.name === name).length === 1) pairs[id] = same[0].id;
    else lost.push(id);
  }
  return { ids: pairs, lost };
}

async function planCalendars(plan: SwitchPlan) {
  const { data, error } = await supabaseAdmin
    .from("coach_unipile_calendar_prefs")
    .select("event_calendar_id, busy_calendar_ids")
    .eq("unipile_account_id", plan.from);
  if (error) throw new Error(`calendars: ${error.message}`);
  if (!data?.length) return;
  const listed = await listUnipileCalendars(plan.to);
  if (!listed.ok) {
    plan.stop.push(`their calendar does not open on the other version: ${listed.error ?? listed.status}`);
    return;
  }
  const after = listed.data ?? [];
  const used = data
    .flatMap((r) => [text(r.event_calendar_id), ...((r.busy_calendar_ids as string[] | null) ?? [])])
    .filter(Boolean);
  if (used.every((id) => after.some((c) => c.id === id))) return;
  const before = must("calendars where they are now", await listUnipileCalendars(plan.from));
  const { ids, lost } = pairCalendars(used, before, after);
  plan.calendars = ids;
  if (lost.length) plan.stop.push("a calendar they use for bookings can't be found on the other version");
}

/** Safe to run twice: ids already changed are left as they are. */
async function moveCalendars(plan: SwitchPlan) {
  if (!Object.keys(plan.calendars).length) return;
  const { data, error } = await supabaseAdmin
    .from("coach_unipile_calendar_prefs")
    .select("coach_id, event_calendar_id, busy_calendar_ids")
    .eq("unipile_account_id", plan.to);
  if (error) throw new Error(`moved, but not their calendar choice: ${error.message}`);
  const now = (id: string) => plan.calendars[id] ?? id;
  for (const row of data ?? []) {
    const { error: failed } = await supabaseAdmin
      .from("coach_unipile_calendar_prefs")
      .update({
        event_calendar_id: row.event_calendar_id && now(row.event_calendar_id as string),
        busy_calendar_ids: ((row.busy_calendar_ids as string[] | null) ?? []).map(now),
      })
      .eq("coach_id", row.coach_id);
    if (failed) throw new Error(`moved, but not their calendar choice: ${failed.message}`);
  }
}

/** What switching this account would change. Reads only. */
export async function planSwitch(
  account: AccountInUse,
  to: string,
  { justScanned = false } = {}
): Promise<SwitchPlan> {
  const from = account.accountId;
  const toV2 = isUnipileV2AccountId(to);
  const plan: SwitchPlan = {
    from, to, account, chats: {}, emails: {}, messages: {}, invites: {}, calendars: {}, stop: [], notes: [],
  };
  if (toV2 === isUnipileV2AccountId(from)) throw new Error("Both ids are on the same version.");
  const v1Account = toV2 ? from : to;

  const target = toV2 ? await v2GetAccount(to) : await getUnipileAccount(to);
  const status = text(((target.data as Rec | undefined)?.sources as Rec[] | undefined)?.[0]?.status);
  if (!justScanned && (!target.ok || (status && status !== "OK"))) {
    plan.stop.push(`not signed in on the other version (${target.ok ? status : target.error ?? target.status})`);
    return plan;
  }
  // Calendar or Sales Navigator can come across signed out while the rest is fine.
  const { status: whole, metadata } = (target.data ?? {}) as Rec;
  if (!justScanned && toV2 && whole === "partial") {
    const parts = Object.entries(((metadata as Rec)?.products_connection_status ?? {}) as Rec);
    const out = parts.filter(([, state]) => state !== "running").map(([name]) => name);
    plan.stop.push(`signed out on v2: ${out.join(", ") || "part of it"}. They need to reconnect first`);
    return plan;
  }
  const { count, error } = await supabaseAdmin
    .from("sales_nav_import_runs")
    .select("id", { count: "exact", head: true })
    .eq("unipile_account_id", from)
    .in("status", ["pending", "running"]);
  if (error) throw new Error(`imports: ${error.message}`);
  if (count) plan.stop.push("a Sales Navigator import is running: wait for it to finish");

  await checkSamePerson(plan);
  await planChats(plan, v1Account, toV2, justScanned);
  if (account.isSupportMailbox) await planSupportEmails(plan, v1Account, toV2);
  await planInvites(plan);
  if (!toV2) await planMessagesBack(plan, v1Account);
  if (isMailingProvider(account.provider)) await planCalendars(plan);
  return plan;
}

/** Writes the plan. Returns how many rows changed, by kind. */
export async function applySwitch(plan: SwitchPlan, switchedAt: string): Promise<Record<string, number>> {
  if (plan.stop.length) throw new Error(`Not safe to switch: ${plan.stop.join("; ")}`);
  const { data, error } = await supabaseAdmin.rpc("unipile_switch_account", {
    p_from: plan.from,
    p_to: plan.to,
    p_switched_at: switchedAt,
    p_chats: plan.chats,
    p_emails: plan.emails,
    p_messages: plan.messages,
    p_invites: plan.invites,
  });
  if (error) throw new Error(error.message);
  await moveCalendars(plan);
  return (data ?? {}) as Record<string, number>;
}

const digits = (name: unknown) => text(name).replace(/\D/g, "");

/** Names on a WhatsApp connection are its number. Unknown counts as the same. */
export function isSameNumber(a: unknown, b: unknown): boolean {
  const [x, y] = [digits(a), digits(b)];
  return x.length < 8 || y.length < 8 || x.slice(-9) === y.slice(-9);
}

type HeldAccount = { unipile_account_id: string; display_name: string | null };

/**
 * The v1 connection a new v2 sign-in replaces: the one v2 copied it from, or
 * else the same phone or address. A coach only ever has one LinkedIn.
 */
export function replacedV1Account(live: Rec, provider: string, held: HeldAccount[]): string | null {
  const onV1 = held.filter((row) => row.unipile_account_id && !isUnipileV2AccountId(row.unipile_account_id));
  const copiedFrom = text((live.metadata as Rec | undefined)?.v1_account_id);
  const name = text(live.name).toLowerCase();
  const old =
    onV1.find((row) => row.unipile_account_id === copiedFrom) ??
    onV1.find((row) =>
      provider === "LINKEDIN"
        ? true
        : provider === "WHATSAPP"
          ? isSameNumber(row.display_name, live.name)
          : Boolean(name) && text(row.display_name).toLowerCase() === name
    );
  return old?.unipile_account_id ?? null;
}

/**
 * An account signed in to again on v2 takes over from its v1 connection, chats
 * and all. False when there was nothing to take over.
 */
export async function takeOverOnV2(oldId: string | null | undefined, newId: string): Promise<boolean> {
  if (!oldId || isUnipileV2AccountId(oldId) || !isUnipileV2AccountId(newId)) return false;
  const account = (await accountsInUse()).find((a) => a.accountId === oldId);
  if (!account) return false;
  const plan = await planSwitch(account, newId, { justScanned: account.provider === "WHATSAPP" });
  await applySwitch(plan, new Date().toISOString());
  return true;
}
