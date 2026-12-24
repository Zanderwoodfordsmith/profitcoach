import { ACCEPT_BUTTON_KIND, isAcceptButtonText } from "@/lib/unipile/acceptButtonText";
import { sendCoachEmail } from "@/lib/email/sendCoachEmail";
import { findContactByIdentity } from "@/lib/contacts/identity";
import {
  linkedInIdentityIncomplete,
  normalizeLinkedInProviderId,
  parseLinkedInIdentity,
  preferLinkedInUrl,
  resolveLinkedInIdentityPair,
} from "@/lib/contacts/linkedinIdentity";
import {
  isChannelOnlySubject,
  looksLikePersonName,
  personNameFromDisplayName,
} from "@/lib/messaging/conversationDisplay";
import { mailboxPersonName } from "@/lib/messaging/threadIdentity";
import {
  downloadMessagingAttachments,
  uploadMessagingAttachment,
} from "@/lib/messaging/messageAttachments";
import type { MessagingAttachmentMeta } from "@/lib/messaging/messageAttachments";
import {
  resolveAccountIdForChannel,
  startFirstUnipileMessage,
} from "@/lib/messaging/startConversation";
import {
  allowlistedEmail,
  channelRequiresKnownContact,
  loadKnownContactIndex,
  matchKnownContact,
} from "@/lib/messaging/knownContacts";
import {
  dropDisallowedWhatsAppThreads,
  liftWhatsAppImportBlock,
} from "@/lib/messaging/whatsappImport";
import { conversationActivityPatch } from "@/lib/messaging/conversationActivity";
import {
  emailNeedsBodyFetch,
  unipileEmailBodyText,
} from "@/lib/messaging/emailBody";
import { prioritizeUnipileChats } from "@/lib/messaging/threadWindow";
import {
  extractReactionEmoji,
  formatReactionPreview,
  isUnipileReactionEvent,
  parseUnipileMessageFlags,
} from "@/lib/messaging/messageReactions";
import {
  applyReactionToParentMessage,
  patchMessageReactionsByUnipileId,
} from "@/lib/messaging/messageReactionsStore";
import { markContactRepliedOnInbound } from "@/lib/prospects/markContactReplied";
import { isUnipileV2AccountId } from "@/lib/unipile/v2/http";
import { emailReplyId, onlyNewSinceSwitch, takeFrom, v2SwitchedAt } from "@/lib/unipile/v2/switchover";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  counterpartForChat,
  counterpartFromAttendees,
  indexAttendeesByProviderId,
  leadDisplayName,
  parseUnipileAttendee,
  type ChatCounterpart,
  type UnipileChatAttendee,
} from "@/lib/unipile/chatCounterpart";
import { whatsappPhoneDigits } from "@/lib/unipile/whatsappIdentity";
import { markContactWhatsAppOn } from "@/lib/unipile/checkWhatsAppOn";
import {
  listUnipileAttendees,
  listUnipileChatAttendees,
  listUnipileChatMessages,
  getUnipileEmail,
  isUnipileAccountNotFound,
  isUnipileAccountDisconnected,
  isUnipileRateLimited,
  listUnipileChats,
  listUnipileEmails,
  sendUnipileChatMessage,
} from "@/lib/unipile/client";
import {
  isMailingProvider,
  isMessagingProvider,
  normalizeUnipileProvider,
  providerToAppChannel,
  type UnipileAppChannel,
} from "@/lib/unipile/providers";

/** Cap Unipile profile lookups per soft sync to stay under provider limits. */
const MAX_LINKEDIN_PAIR_RESOLVES_PER_SYNC = 12;
const MAX_EMAIL_BODY_FETCHES_PER_SYNC = 25;
const MAX_EMPTY_THREAD_PULLS_PER_SOFT_SYNC = 10;
const EMAIL_PAGE_SIZE = 50;
const EMAIL_SOFT_PAGES = 3;
const EMAIL_FORCE_PAGES = 12;
const CHAT_PAGE_SIZE = 80;
const CHAT_SOFT_PAGES = 1;
const CHAT_FORCE_PAGES = 2;
/** Chat message pages to walk back when a changed chat has a burst of new messages. */
const CHAT_MESSAGE_PAGE_SIZE = 50;
const CHAT_MESSAGE_MAX_PAGES = 3;
/** Quick syncs look this far behind the saved marker, so late-stamped items are not skipped. */
export const SYNC_OVERLAP_MS = 15 * 60 * 1000;
/** Hard cap on a single provider call. Email list pages can take ~19s. */
const LIST_CALL_TIMEOUT_MS = 25_000;
const ITEM_CALL_TIMEOUT_MS = 15_000;
/** After "too many requests", leave the account alone this long. */
const RATE_LIMIT_BACKOFF_MS = 15 * 60 * 1000;
/** Default time budget for starting new provider calls in one run. */
export const DEFAULT_SYNC_BUDGET_MS = 40_000;
/** Lock lasts the run's time budget plus this, so a crashed run frees it soon. */
const SYNC_LOCK_SLACK_SECONDS = 60;

function previewOf(text: string | null | undefined) {
  const t = (text || "").replace(/\s+/g, " ").trim();
  return t.slice(0, 160);
}

function emailThreadKey(threadId: string | null | undefined, emailId: string) {
  const tid = (threadId || "").trim();
  if (tid) return `email_thread:${tid}`;
  return `email:${emailId}`;
}

type PagedList = {
  ok: boolean;
  items: Array<Record<string, unknown>>;
  /** Listing reached its end or its page cap. */
  complete: boolean;
  accountMissing?: boolean;
  disconnected?: boolean;
  rateLimited?: boolean;
  /** Unipile's own limiter said when to come back. */
  retryAfterSeconds?: number;
  error?: string;
};

/**
 * A quick sync hit its page cap: more changed since the marker than one run
 * reads (600 emails / 240 chats). Count it as finished so the marker moves on
 * instead of re-reading the same newest pages forever. Same ceiling the old
 * sync had; the note lands in the run log.
 */
const PAGE_CAP_NOTE =
  "More changed since the last sync than one run reads; oldest part of the gap skipped.";

async function listUnipileEmailsPaged(input: {
  accountId: string;
  metaOnly: boolean;
  maxPages: number;
  deadlineAt?: number;
  /** ISO: only emails after this (quick sync). Null = newest pages. */
  after?: string | null;
}): Promise<PagedList> {
  const items: Array<Record<string, unknown>> = [];
  let cursor: string | null = null;
  for (let page = 0; page < input.maxPages; page += 1) {
    if (input.deadlineAt && Date.now() > input.deadlineAt) {
      return { ok: true, items, complete: false };
    }
    const listed = await listUnipileEmails({
      account_id: input.accountId,
      limit: EMAIL_PAGE_SIZE,
      meta_only: input.metaOnly,
      cursor,
      after: input.after ?? null,
      timeoutMs: LIST_CALL_TIMEOUT_MS,
    });
    if (!listed.ok) {
      return {
        ok: false,
        items,
        complete: false,
        accountMissing: isUnipileAccountNotFound(listed),
        disconnected: isUnipileAccountDisconnected(listed),
        rateLimited: isUnipileRateLimited(listed),
        retryAfterSeconds: listed.retryAfterSeconds,
        error: listed.error,
      };
    }
    const pageItems = listed.data?.items ?? [];
    items.push(...pageItems);
    cursor = listed.data?.cursor ?? null;
    if (!cursor || pageItems.length === 0) {
      return { ok: true, items, complete: true };
    }
  }
  // Page cap hit with more left: older history is out of reach either way.
  return {
    ok: true,
    items,
    complete: true,
    error: input.after ? PAGE_CAP_NOTE : undefined,
  };
}

async function listUnipileChatsPaged(input: {
  accountId: string;
  maxPages: number;
  deadlineAt?: number;
  /** ISO: only chats with activity after this (quick sync). */
  after?: string | null;
}): Promise<PagedList> {
  const items: Array<Record<string, unknown>> = [];
  let cursor: string | null = null;
  for (let page = 0; page < input.maxPages; page += 1) {
    if (input.deadlineAt && Date.now() > input.deadlineAt) {
      return { ok: true, items, complete: false };
    }
    const listed = await listUnipileChats({
      account_id: input.accountId,
      limit: CHAT_PAGE_SIZE,
      cursor,
      after: input.after ?? null,
      timeoutMs: LIST_CALL_TIMEOUT_MS,
    });
    if (!listed.ok) {
      return {
        ok: false,
        items,
        complete: false,
        accountMissing: isUnipileAccountNotFound(listed),
        disconnected: isUnipileAccountDisconnected(listed),
        rateLimited: isUnipileRateLimited(listed),
        retryAfterSeconds: listed.retryAfterSeconds,
        error: listed.error,
      };
    }
    const pageItems = listed.data?.items ?? [];
    items.push(...pageItems);
    cursor = listed.data?.cursor ?? null;
    if (!cursor || pageItems.length === 0) {
      return { ok: true, items, complete: true };
    }
  }
  return {
    ok: true,
    items,
    complete: true,
    error: input.after ? PAGE_CAP_NOTE : undefined,
  };
}

/** Soft syncs (inbox open) skip if last run was within this window. Cron/force bypass. */
export const LINKEDIN_INBOX_SOFT_SYNC_MS = 2 * 60 * 60 * 1000;
export const UNIPILE_INBOX_SOFT_SYNC_MS = LINKEDIN_INBOX_SOFT_SYNC_MS;

/** Just under four hours, so the hourly run that lands on the fourth isn't missed. */
const V2_LINKEDIN_POLL_MS = 4 * 60 * 60 * 1000 - 10 * 60 * 1000;

/** The later of the sync's own marker and the moment the account moved to v2. */
function sinceSwitch(after: string | null | undefined, switchedAt: number | null): string | null {
  if (!switchedAt) return after ?? null;
  return new Date(Math.max(takeFrom(switchedAt), after ? Date.parse(after) : 0)).toISOString();
}

type AccountSyncResult = {
  chats: number;
  messages: number;
  /** Unipile 404 — the session was deleted or merged on their side. */
  accountMissing?: boolean;
  /** Everything in the window was handled; safe to move the marker. */
  complete?: boolean;
  /** Provider login lapsed; the coach must reconnect. */
  disconnected?: boolean;
  /** Provider said slow down; stop and back off. */
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  error?: string;
};

type ChatMessageInput = {
  conversationId: string;
  coachId: string;
  channel: UnipileAppChannel;
  messageId: string;
  text: string;
  direction: "inbound" | "outbound";
  createdAt: string;
  metadata?: Record<string, unknown>;
};

/** One round-trip per chat; per-row fallback keeps a bad row from dropping the rest. */
async function upsertChatMessages(rows: ChatMessageInput[]): Promise<number> {
  if (!rows.length) return 0;
  const { error } = await supabaseAdmin.from("messaging_messages").upsert(
    rows.map((row) => ({
      conversation_id: row.conversationId,
      coach_id: row.coachId,
      channel: row.channel,
      direction: row.direction,
      status: "delivered",
      body_text: row.text,
      unipile_message_id: row.messageId,
      metadata: row.metadata ?? {},
      created_at: row.createdAt,
    })),
    { onConflict: "unipile_message_id", ignoreDuplicates: true }
  );
  if (!error) return rows.length;
  let ok = 0;
  for (const row of rows) {
    if (await upsertChatMessage(row)) ok += 1;
  }
  return ok;
}

async function upsertChatMessage(input: ChatMessageInput) {
  const { error } = await supabaseAdmin.from("messaging_messages").upsert(
    {
      conversation_id: input.conversationId,
      coach_id: input.coachId,
      channel: input.channel,
      direction: input.direction,
      status: "delivered",
      body_text: input.text,
      unipile_message_id: input.messageId,
      metadata: input.metadata ?? {},
      created_at: input.createdAt,
    },
    { onConflict: "unipile_message_id", ignoreDuplicates: true }
  );
  if (error && error.code !== "23505") {
    await supabaseAdmin.from("messaging_messages").insert({
      conversation_id: input.conversationId,
      coach_id: input.coachId,
      channel: input.channel,
      direction: input.direction,
      status: "delivered",
      body_text: input.text,
      unipile_message_id: input.messageId,
      metadata: input.metadata ?? {},
      created_at: input.createdAt,
    });
  }
  return !error || error.code === "23505";
}

async function loadAttendeesByProviderId(
  unipileAccountId: string
): Promise<Map<string, UnipileChatAttendee>> {
  const listed = await listUnipileAttendees({
    account_id: unipileAccountId,
    limit: 250,
  });
  const attendees = (listed.data?.items ?? [])
    .map(parseUnipileAttendee)
    .filter((a): a is UnipileChatAttendee => Boolean(a));
  return indexAttendeesByProviderId(attendees);
}

async function resolveChatCounterpart(input: {
  unipileAccountId: string;
  chat: Record<string, unknown>;
  chatId: string;
  channel: UnipileAppChannel;
  attendeesByProviderId: Map<string, UnipileChatAttendee>;
  leadName: string | null;
  fetchIfMissing?: boolean;
}): Promise<ChatCounterpart> {
  // On v2 each chat carries its own people instead of one list per account.
  const inChat = Array.isArray(input.chat.attendees)
    ? input.chat.attendees
        .map(parseUnipileAttendee)
        .filter((a): a is UnipileChatAttendee => Boolean(a))
    : [];
  const fromList = counterpartForChat(
    input.chat,
    inChat.length ? indexAttendeesByProviderId(inChat) : input.attendeesByProviderId,
    input.channel
  );
  let counterpart = fromList;
  if (!counterpart.name && input.fetchIfMissing !== false) {
    const fetched = await listUnipileChatAttendees({
      account_id: input.unipileAccountId,
      chat_id: input.chatId,
    });
    if (fetched.ok) {
      const attendees = (fetched.data?.items ?? [])
        .map(parseUnipileAttendee)
        .filter((a): a is UnipileChatAttendee => Boolean(a));
      const fromChat = counterpartFromAttendees(attendees);
      counterpart = {
        ...counterpart,
        name: fromChat.name || counterpart.name,
        pictureUrl: fromChat.pictureUrl || counterpart.pictureUrl,
        profileUrl: fromChat.profileUrl || counterpart.profileUrl,
        occupation: fromChat.occupation || counterpart.occupation,
        email: fromChat.email || counterpart.email,
        providerId: fromChat.providerId || counterpart.providerId,
        phone: fromChat.phone || counterpart.phone,
      };
    }
  }
  if (!counterpart.name && input.leadName) {
    counterpart = { ...counterpart, name: input.leadName };
  }
  return counterpart;
}

async function backfillUnnamedChatIdentities(input: {
  coachId: string;
  channel: UnipileAppChannel;
  deadlineAt?: number;
}): Promise<void> {
  const columns =
    "id, unipile_chat_id, unipile_account_id, prospect_name, subject, prospect_avatar_url, prospect_linkedin_url";
  // Unnamed threads first, so an older "Unknown contact" is not skipped forever.
  const { data: unnamed } = await supabaseAdmin
    .from("messaging_conversations")
    .select(columns)
    .eq("coach_id", input.coachId)
    .eq("last_channel", input.channel)
    .not("unipile_chat_id", "is", null)
    .or('prospect_name.is.null,prospect_name.in.("Unknown contact","Unknown")')
    .order("last_message_at", { ascending: false })
    .limit(25);
  const { data: recent } = await supabaseAdmin
    .from("messaging_conversations")
    .select(columns)
    .eq("coach_id", input.coachId)
    .eq("last_channel", input.channel)
    .not("unipile_chat_id", "is", null)
    .order("last_message_at", { ascending: false })
    .limit(80);
  const unnamedIds = new Set((unnamed ?? []).map((row) => row.id));
  const rows = [
    ...(unnamed ?? []),
    ...(recent ?? []).filter((row) => !unnamedIds.has(row.id)),
  ];

  let fetched = 0;
  for (const row of rows) {
    const existingName = (row.prospect_name as string | null) ?? null;
    const existingAvatar = (row.prospect_avatar_url as string | null) ?? null;
    const existingLinkedIn = (row.prospect_linkedin_url as string | null) ?? null;
    if (looksLikePersonName(existingName) && existingAvatar && existingLinkedIn)
      continue;
    const chatId = String(row.unipile_chat_id || "");
    if (!chatId) continue;
    if (fetched >= 25) break;
    if (input.deadlineAt && Date.now() > input.deadlineAt) break;

    const listed = await listUnipileChatAttendees({
      account_id: String(row.unipile_account_id ?? ""),
      chat_id: chatId,
    });
    fetched += 1;
    if (isUnipileRateLimited(listed)) break;
    if (!listed.ok) continue;
    const attendees = (listed.data?.items ?? [])
      .map(parseUnipileAttendee)
      .filter((a): a is UnipileChatAttendee => Boolean(a));
    const counterpart = counterpartFromAttendees(attendees);
    if (!counterpart.name && !counterpart.pictureUrl) continue;

    const patch = identityPatch({
      channel: input.channel,
      counterpart,
      existingName,
      existingSubject: (row.subject as string | null) ?? null,
      linkedinUrl: counterpart.profileUrl,
      linkedinProviderId: counterpart.providerId,
    });
    if (
      !patch.prospect_name &&
      !patch.prospect_avatar_url &&
      !patch.prospect_linkedin_url &&
      !patch.prospect_linkedin_provider_id
    )
      continue;
    await supabaseAdmin
      .from("messaging_conversations")
      .update(patch)
      .eq("id", row.id);
  }
}

function identityPatch(input: {
  channel: UnipileAppChannel;
  counterpart: ChatCounterpart;
  leadContactId?: string | null;
  existingName?: string | null;
  existingSubject?: string | null;
  linkedinUrl?: string | null;
  linkedinProviderId?: string | null;
}): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    last_channel: input.channel,
  };
  const resolvedName = personNameFromDisplayName(input.counterpart.name);
  if (resolvedName) {
    patch.prospect_name = resolvedName.slice(0, 200);
  }
  if (input.counterpart.pictureUrl) {
    patch.prospect_avatar_url = input.counterpart.pictureUrl;
  }
  if (input.channel !== "whatsapp") {
    const liUrl =
      input.linkedinUrl || input.counterpart.profileUrl || null;
    if (liUrl) patch.prospect_linkedin_url = liUrl;
    const providerId =
      normalizeLinkedInProviderId(input.linkedinProviderId) ||
      normalizeLinkedInProviderId(input.counterpart.providerId);
    if (providerId) patch.prospect_linkedin_provider_id = providerId;
  }
  if (input.counterpart.email) {
    patch.prospect_email = input.counterpart.email;
  }
  if (input.channel === "whatsapp" && input.counterpart.phone) {
    patch.prospect_phone = input.counterpart.phone;
  }
  const occupation = input.counterpart.occupation;
  if (
    occupation &&
    (!input.existingSubject ||
      isChannelOnlySubject(input.existingSubject, input.channel))
  ) {
    patch.subject = occupation.slice(0, 200);
  }
  if (input.leadContactId) patch.contact_id = input.leadContactId;
  return patch;
}

/**
 * Latest messages for one chat. For a chat we already hold, keep walking back
 * a page at a time until we reach a message we have (a burst of new ones).
 */
async function pullChatMessages(input: {
  unipileAccountId: string;
  chatId: string;
  existingConversationId: string | null;
  deadlineAt?: number;
  /** Epoch ms: older messages came in before the account moved to v2. */
  notBefore?: number | null;
}): Promise<{
  ok: boolean;
  items: Array<Record<string, unknown>>;
  rateLimited?: boolean;
  /** Chat no longer exists on the provider side. */
  gone?: boolean;
  error?: string;
}> {
  const items: Array<Record<string, unknown>> = [];
  let cursor: string | null = null;
  for (let page = 0; page < CHAT_MESSAGE_MAX_PAGES; page += 1) {
    if (page > 0 && input.deadlineAt && Date.now() > input.deadlineAt) break;
    const res = await listUnipileChatMessages({
      account_id: input.unipileAccountId,
      chat_id: input.chatId,
      limit: CHAT_MESSAGE_PAGE_SIZE,
      cursor,
      timeoutMs: ITEM_CALL_TIMEOUT_MS,
    });
    if (!res.ok) {
      const rateLimited = isUnipileRateLimited(res);
      // Later pages are a bonus; keep what the first page gave us.
      if (page > 0 && !rateLimited) break;
      return {
        ok: page > 0,
        items,
        rateLimited,
        gone: res.status === 404,
        error: res.error,
      };
    }
    const pageItems = res.data?.items ?? [];
    items.push(...pageItems);
    cursor = res.data?.cursor ?? null;
    if (!cursor || pageItems.length === 0 || !input.existingConversationId) {
      break;
    }
    const notBefore = input.notBefore;
    if (notBefore && pageItems.some((m) => Date.parse(String(m.timestamp ?? "")) < notBefore)) {
      break;
    }
    const ids = pageItems
      .map((m) => String(m.id || m.message_id || ""))
      .filter(Boolean);
    if (!ids.length) break;
    const { data: known } = await supabaseAdmin
      .from("messaging_messages")
      .select("id")
      .eq("conversation_id", input.existingConversationId)
      .in("unipile_message_id", ids)
      .limit(1);
    if (known?.length) break;
  }
  return { ok: true, items };
}

async function syncMessagingAccount(input: {
  coachId: string;
  unipileAccountId: string;
  channel: UnipileAppChannel;
  /** Full history pull. Soft visits skip unchanged chats. */
  includeMessages?: boolean;
  /** Soft open: only fetch messages when Unipile shows newer activity. */
  messagesOnlyIfStale?: boolean;
  /** Cap expensive LinkedIn vanity↔provider resolves (0 = skip). */
  maxLinkedInPairResolves?: number;
  /** Open inbox thread(s) — pull these chats first. */
  priorityChatIds?: string[];
  /** Epoch ms — stop between chats so a serverless run ends cleanly. */
  deadlineAt?: number;
  /** Extra chat list pages beyond the first 80. Soft = 1, force = more. */
  maxPages?: number;
  /**
   * Quick sync: only chats active after this ISO time. Every listed chat
   * then gets its messages pulled (it changed, by definition).
   */
  after?: string | null;
  /**
   * Skip chats whose time and unread count match ours before any per-chat
   * lookups (one query for the whole page). The nightly pass leaves this off
   * so names, photos, contact links and empty threads get repaired.
   */
  skipUnchanged?: boolean;
}): Promise<AccountSyncResult> {
  const syncChannel = input.channel;
  if (syncChannel === "whatsapp") {
    // Never list recent WhatsApp chats or backfill history. Personal threads
    // stay on the phone. New messages arrive by webhook for pool, prospect,
    // and client numbers the coach has not blocked.
    const dropped = await dropDisallowedWhatsAppThreads(input.coachId);
    return { ...dropped, complete: true };
  }

  let chats = 0;
  let messages = 0;
  let cutShort = false;
  let rateLimited = false;
  let lastError: string | undefined;
  const switchedAt = await v2SwitchedAt(input.unipileAccountId);
  const listed = await listUnipileChatsPaged({
    accountId: input.unipileAccountId,
    maxPages: input.maxPages ?? CHAT_SOFT_PAGES,
    deadlineAt: input.deadlineAt,
    after: sinceSwitch(input.after, switchedAt),
  });
  if (!listed.ok) {
    return {
      chats,
      messages,
      complete: false,
      accountMissing: listed.accountMissing,
      disconnected: listed.disconnected,
      rateLimited: listed.rateLimited,
      retryAfterSeconds: listed.retryAfterSeconds,
      error: listed.error,
    };
  }
  const items = prioritizeUnipileChats(
    listed.items,
    (chat) => String(chat.id || chat.chat_id || ""),
    input.priorityChatIds ?? []
  );
  const priorityChatSet = new Set(
    (input.priorityChatIds ?? []).map((id) => id.trim()).filter(Boolean)
  );
  // Nothing changed: no need to ask the provider for the attendee list.
  const attendeesByProviderId = items.length
    ? await loadAttendeesByProviderId(input.unipileAccountId)
    : new Map<string, UnipileChatAttendee>();
  const includeMessages = input.includeMessages !== false;
  const messagesOnlyIfStale = Boolean(input.messagesOnlyIfStale);
  const requireKnown = channelRequiresKnownContact(input.channel);
  const knownContacts = requireKnown
    ? await loadKnownContactIndex(input.coachId)
    : null;
  const maxPairResolves =
    input.maxLinkedInPairResolves ??
    (includeMessages && !messagesOnlyIfStale
      ? MAX_LINKEDIN_PAIR_RESOLVES_PER_SYNC
      : 0);
  let linkedInPairResolves = 0;
  let emptyThreadPulls = 0;

  const unchangedChatIds = new Set<string>();
  if (input.skipUnchanged && includeMessages && messagesOnlyIfStale) {
    const listedIds = items
      .map((chat) => String(chat.id || chat.chat_id || ""))
      .filter(Boolean);
    for (let i = 0; i < listedIds.length; i += 100) {
      const { data: rows } = await supabaseAdmin
        .from("messaging_conversations")
        .select("unipile_chat_id, last_message_at, unread_count, last_preview")
        .eq("coach_id", input.coachId)
        .in("unipile_chat_id", listedIds.slice(i, i + 100));
      const byId = new Map(
        (rows ?? []).map((row) => [String(row.unipile_chat_id), row])
      );
      for (const chat of items) {
        const chatId = String(chat.id || chat.chat_id || "");
        const local = byId.get(chatId);
        if (!local || priorityChatSet.has(chatId)) continue;
        const stamp = String(chat.timestamp || chat.last_message_at || "").trim();
        const remoteAt = stamp ? new Date(stamp).getTime() : 0;
        const localAt = local.last_message_at
          ? new Date(local.last_message_at as string).getTime()
          : 0;
        const remoteUnread = Number(chat.unread_count) || 0;
        const localUnread = Number(local.unread_count) || 0;
        const hasPreview = Boolean(
          (local.last_preview as string | null)?.trim()
        );
        if (
          Number.isFinite(remoteAt) &&
          remoteAt <= localAt + 1000 &&
          remoteUnread <= localUnread &&
          hasPreview
        ) {
          unchangedChatIds.add(chatId);
        }
      }
    }
  }

  for (const chat of items) {
    if (input.deadlineAt && Date.now() > input.deadlineAt) {
      cutShort = true;
      break;
    }
    const chatId = String(chat.id || chat.chat_id || "");
    if (!chatId) continue;
    if (unchangedChatIds.has(chatId)) continue;

    let { data: lead } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .select(
        "id, contact_id, campaign_id, first_name, last_name, linkedin_url, linkedin_provider_id, created_at"
      )
      .eq("coach_id", input.coachId)
      .eq("unipile_chat_id", chatId)
      .maybeSingle();

    if (!lead) {
      const providerId = String(chat.attendee_provider_id || "").trim();
      if (providerId) {
        const { data: byProvider } = await supabaseAdmin
          .from("linkedin_campaign_leads")
          .select(
            "id, contact_id, campaign_id, first_name, last_name, linkedin_url, linkedin_provider_id, created_at"
          )
          .eq("coach_id", input.coachId)
          .eq("linkedin_provider_id", providerId)
          .maybeSingle();
        if (byProvider?.id) {
          lead = byProvider;
          await supabaseAdmin
            .from("linkedin_campaign_leads")
            .update({ unipile_chat_id: chatId })
            .eq("id", byProvider.id)
            .is("unipile_chat_id", null);
        }
      }
    }

    const counterpart = await resolveChatCounterpart({
      unipileAccountId: input.unipileAccountId,
      chat,
      chatId,
      channel: input.channel,
      attendeesByProviderId,
      leadName: leadDisplayName(lead),
      fetchIfMissing: true,
    });
    const prospectName =
      personNameFromDisplayName(counterpart.name) ||
      counterpart.name ||
      "Unknown contact";

    let conversationId: string | null = null;
    const { data: existingConv } = await supabaseAdmin
      .from("messaging_conversations")
      .select(
        "id, prospect_name, subject, prospect_avatar_url, contact_id, prospect_linkedin_url, prospect_linkedin_provider_id, last_message_at, unread_count, last_preview"
      )
      .eq("coach_id", input.coachId)
      .eq("unipile_chat_id", chatId)
      .maybeSingle();

    let linkedInPair = parseLinkedInIdentity({
      linkedinUrl:
        input.channel === "linkedin"
          ? counterpart.profileUrl ||
            (lead?.linkedin_url as string | null) ||
            (existingConv?.prospect_linkedin_url as string | null)
          : null,
      providerId:
        input.channel === "linkedin"
          ? counterpart.providerId ||
            (lead?.linkedin_provider_id as string | null) ||
            (existingConv?.prospect_linkedin_provider_id as string | null)
          : null,
    });
    if (
      input.channel === "linkedin" &&
      linkedInIdentityIncomplete(linkedInPair) &&
      linkedInPairResolves < maxPairResolves &&
      (linkedInPair.providerId || linkedInPair.linkedinUrl)
    ) {
      linkedInPairResolves += 1;
      linkedInPair = await resolveLinkedInIdentityPair({
        linkedinUrl: linkedInPair.linkedinUrl,
        providerId: linkedInPair.providerId,
        publicIdentifier: linkedInPair.publicIdentifier,
        unipileAccountId: input.unipileAccountId,
      });
    }

    const waPhoneDigits =
      input.channel === "whatsapp"
        ? whatsappPhoneDigits({
            phoneNumber: counterpart.phone,
            publicIdentifier: String(chat.attendee_public_identifier || ""),
            providerId:
              counterpart.providerId ||
              String(chat.attendee_provider_id || ""),
            name: counterpart.name,
          })
        : null;
    const known =
      requireKnown && knownContacts
        ? matchKnownContact(knownContacts, {
            email: counterpart.email,
            phone: waPhoneDigits,
          })
        : null;

    let linkedContactId =
      (lead?.contact_id as string | null) ||
      (existingConv?.contact_id as string | null) ||
      known?.id ||
      null;

    if (!linkedContactId && input.channel === "linkedin") {
      const matched = await findContactByIdentity(input.coachId, {
        linkedinUrl: linkedInPair.linkedinUrl,
        linkedinProviderId: linkedInPair.providerId,
        email: counterpart.email,
      });
      if (matched?.id) linkedContactId = matched.id;
    }

    if (
      linkedContactId &&
      input.channel === "linkedin" &&
      (linkedInPair.providerId || linkedInPair.hasVanity)
    ) {
      // Absorb blanks / upgrade ACo → vanity on the matched contact.
      const { data: existingContact } = await supabaseAdmin
        .from("contacts")
        .select("linkedin_url, linkedin_provider_id")
        .eq("id", linkedContactId)
        .maybeSingle();
      if (existingContact) {
        const nextUrl = preferLinkedInUrl(
          existingContact.linkedin_url as string | null,
          linkedInPair.linkedinUrl
        );
        const patch: Record<string, unknown> = {};
        if (
          nextUrl &&
          nextUrl !== (existingContact.linkedin_url as string | null)
        ) {
          patch.linkedin_url = nextUrl;
        }
        if (
          linkedInPair.providerId &&
          !existingContact.linkedin_provider_id
        ) {
          patch.linkedin_provider_id = linkedInPair.providerId;
        }
        if (Object.keys(patch).length) {
          const { error: contactUpdateError } = await supabaseAdmin
            .from("contacts")
            .update(patch)
            .eq("id", linkedContactId);
          // Unique conflict on vanity URL usually means another contact
          // already holds it — leave merge to the coach UI.
          if (
            contactUpdateError &&
            contactUpdateError.code !== "23505"
          ) {
            console.error(
              "inbox sync contact linkedin bridge:",
              contactUpdateError.message
            );
          }
        }
      }
    }

    if (
      lead?.id &&
      input.channel === "linkedin" &&
      (linkedInPair.providerId || linkedInPair.hasVanity)
    ) {
      const leadPatch: Record<string, unknown> = {};
      if (
        linkedInPair.providerId &&
        linkedInPair.providerId !== (lead.linkedin_provider_id as string | null)
      ) {
        leadPatch.linkedin_provider_id = linkedInPair.providerId;
      }
      const nextLeadUrl = preferLinkedInUrl(
        lead.linkedin_url as string | null,
        linkedInPair.linkedinUrl
      );
      if (
        nextLeadUrl &&
        nextLeadUrl !== (lead.linkedin_url as string | null)
      ) {
        leadPatch.linkedin_url = nextLeadUrl;
      }
      if (linkedContactId && !lead.contact_id) {
        leadPatch.contact_id = linkedContactId;
      }
      if (Object.keys(leadPatch).length) {
        await supabaseAdmin
          .from("linkedin_campaign_leads")
          .update(leadPatch)
          .eq("id", lead.id);
      }
    }

    if (requireKnown && !linkedContactId) {
      // Personal channel — do not pull private chats into Conversations.
      continue;
    }

    chats += 1;

    const identity = identityPatch({
      channel: input.channel,
      counterpart,
      leadContactId: linkedContactId,
      existingName: (existingConv?.prospect_name as string | null) ?? null,
      existingSubject: (existingConv?.subject as string | null) ?? null,
      linkedinUrl:
        input.channel === "linkedin" ? linkedInPair.linkedinUrl : null,
      linkedinProviderId:
        input.channel === "linkedin" ? linkedInPair.providerId : null,
    });
    if (waPhoneDigits && input.channel === "whatsapp") {
      identity.prospect_phone = `+${waPhoneDigits}`;
    }
    if (input.channel === "whatsapp") {
      // Clear accidental LinkedIn URLs built from WhatsApp JIDs.
      identity.prospect_linkedin_url = null;
      identity.prospect_linkedin_provider_id = null;
    }
    if (known?.full_name) {
      identity.prospect_name = known.full_name;
    }

    if (
      input.channel === "whatsapp" &&
      linkedContactId &&
      waPhoneDigits
    ) {
      void markContactWhatsAppOn({
        coachId: input.coachId,
        contactId: linkedContactId,
        phone: waPhoneDigits,
      }).catch(() => {
        /* best-effort */
      });
    }

    if (existingConv?.id) {
      conversationId = existingConv.id as string;
      const chatTimestamp = String(
        chat.timestamp || chat.last_message_at || ""
      ).trim();
      const remoteUnread = Number(chat.unread_count);
      const metaPatch: Record<string, unknown> = { ...identity };
      if (chatTimestamp) {
        const remoteAt = new Date(chatTimestamp).getTime();
        const localAt = existingConv.last_message_at
          ? new Date(existingConv.last_message_at as string).getTime()
          : 0;
        if (Number.isFinite(remoteAt) && remoteAt > localAt) {
          metaPatch.last_message_at = new Date(remoteAt).toISOString();
        }
      }
      if (Number.isFinite(remoteUnread) && remoteUnread >= 0) {
        metaPatch.unread_count = remoteUnread;
      }
      await supabaseAdmin
        .from("messaging_conversations")
        .update(metaPatch)
        .eq("id", conversationId);
    } else {
      const { data: created } = await supabaseAdmin
        .from("messaging_conversations")
        .insert({
          coach_id: input.coachId,
          contact_id: linkedContactId,
          prospect_name: known?.full_name || prospectName,
          prospect_email: counterpart.email || known?.email || null,
          prospect_phone: waPhoneDigits
            ? `+${waPhoneDigits}`
            : known?.phone || null,
          prospect_avatar_url: counterpart.pictureUrl,
          prospect_linkedin_url:
            input.channel === "whatsapp" ? null : linkedInPair.linkedinUrl,
          prospect_linkedin_provider_id:
            input.channel === "whatsapp" ? null : linkedInPair.providerId,
          subject: counterpart.occupation || null,
          unipile_chat_id: chatId,
          unipile_account_id: input.unipileAccountId,
          last_channel: input.channel,
          last_message_at: String(chat.timestamp || "").trim()
            ? new Date(String(chat.timestamp)).toISOString()
            : new Date().toISOString(),
          unread_count: Number(chat.unread_count) || 0,
        })
        .select("id")
        .maybeSingle();
      conversationId = (created?.id as string) ?? null;
    }
    if (!conversationId) continue;

    let shouldPullMessages = includeMessages;
    const isPriorityChat = priorityChatSet.has(chatId);
    // Quick sync lists only chats that changed, so always pull them. This
    // also heals chats a webhook bumped without storing the message.
    if (includeMessages && messagesOnlyIfStale && !isPriorityChat && !input.after) {
      if (!existingConv?.id) {
        shouldPullMessages = true;
      } else {
        const chatTimestamp = String(
          chat.timestamp || chat.last_message_at || ""
        ).trim();
        const remoteAt = chatTimestamp
          ? new Date(chatTimestamp).getTime()
          : 0;
        const localAt = existingConv.last_message_at
          ? new Date(existingConv.last_message_at as string).getTime()
          : 0;
        const remoteUnread = Number(chat.unread_count) || 0;
        const localUnread = Number(existingConv.unread_count) || 0;
        shouldPullMessages =
          (Number.isFinite(remoteAt) && remoteAt > localAt + 1000) ||
          remoteUnread > localUnread ||
          !(existingConv.last_preview as string | null)?.trim();
        // A webhook can bump last_message_at without storing the message;
        // the timestamps then look current while the thread is empty.
        if (
          !shouldPullMessages &&
          emptyThreadPulls < MAX_EMPTY_THREAD_PULLS_PER_SOFT_SYNC
        ) {
          const { data: anyStored } = await supabaseAdmin
            .from("messaging_messages")
            .select("id")
            .eq("conversation_id", existingConv.id)
            .limit(1);
          if (!anyStored?.length) {
            emptyThreadPulls += 1;
            shouldPullMessages = true;
          }
        }
      }
    }

    if (!shouldPullMessages) continue;

    const pulled = await pullChatMessages({
      unipileAccountId: input.unipileAccountId,
      chatId,
      existingConversationId: existingConv?.id
        ? (existingConv.id as string)
        : null,
      deadlineAt: input.deadlineAt,
      notBefore: switchedAt ? takeFrom(switchedAt) : null,
    });
    if (pulled.rateLimited) {
      rateLimited = true;
      lastError = pulled.error;
      break;
    }
    if (!pulled.ok) {
      // A deleted chat is done; anything else means retry next run.
      if (!pulled.gone) {
        cutShort = true;
        lastError = pulled.error;
      }
      continue;
    }

    const freshItems = switchedAt
      ? await onlyNewSinceSwitch({
          items: pulled.items,
          key: (m) => ({
            direction: m.is_sender ? "outbound" : "inbound",
            text: parseUnipileMessageFlags(m).text,
            at: Date.parse(String(m.timestamp ?? "")),
          }),
          switchedAt,
          conversationId: conversationId,
        })
      : pulled.items;

    let latestAt: string | null = null;
    let latestPreview: string | null = null;
    let latestDirection: "inbound" | "outbound" | null = null;
    let inboundSeen = false;
    // Messages from before they joined the campaign aren't a reply to it (SUP-0759).
    let leadInboundSeen = false;
    const leadJoinedAt = lead?.created_at ? Date.parse(String(lead.created_at)) : NaN;

    const plainMessages: ChatMessageInput[] = [];
    const reactionPatches: Array<{
      unipileMessageId: string;
      reactions: ReturnType<typeof parseUnipileMessageFlags>["reactions"];
    }> = [];
    const reactionEvents: Array<{
      messageId: string;
      emoji: string;
      parentId: string | null;
      eventType: number | null;
      isSender: boolean;
      direction: "inbound" | "outbound";
      createdAt: string;
    }> = [];

    for (const msg of freshItems) {
      const messageId = String(msg.id || msg.message_id || "");
      if (!messageId) continue;
      const flags = parseUnipileMessageFlags(msg as Record<string, unknown>);
      const text = flags.text;
      const isSender =
        Boolean(msg.is_sender) ||
        String(msg.folder || "").toLowerCase() === "sent" ||
        String(msg.direction || "").toLowerCase() === "outbound";
      const direction = isSender ? "outbound" : "inbound";
      const createdAt =
        (msg.timestamp as string) ||
        (msg.sent_at as string) ||
        (msg.date as string) ||
        new Date().toISOString();

      if (isUnipileReactionEvent(flags)) {
        const emoji = extractReactionEmoji(text);
        reactionEvents.push({
          messageId,
          emoji,
          parentId: flags.parentId,
          eventType: flags.eventType,
          isSender,
          direction,
          createdAt,
        });
        if (!latestAt || new Date(createdAt) >= new Date(latestAt)) {
          latestAt = createdAt;
          latestPreview = formatReactionPreview(emoji, { isSender });
          latestDirection = direction;
        }
        continue;
      }

      // Pressing Accept on LinkedIn sends a set message: shown, but not a reply.
      const acceptButton =
        direction === "inbound" &&
        input.channel === "linkedin" &&
        isAcceptButtonText(text);
      plainMessages.push({
        conversationId,
        coachId: input.coachId,
        channel: input.channel,
        messageId,
        text,
        direction,
        createdAt,
        metadata: {
          chat_id: chatId,
          ...(acceptButton ? { kind: ACCEPT_BUTTON_KIND } : {}),
          ...(flags.reactions.length ? { reactions: flags.reactions } : {}),
        },
      });
      if (flags.reactions.length) {
        reactionPatches.push({
          unipileMessageId: messageId,
          reactions: flags.reactions,
        });
      }

      if (!latestAt || new Date(createdAt) >= new Date(latestAt)) {
        latestAt = createdAt;
        latestPreview = previewOf(text);
        latestDirection = direction;
      }
      if (direction === "inbound" && !acceptButton) {
        inboundSeen = true;
        if (!(Date.parse(createdAt) < leadJoinedAt)) leadInboundSeen = true;
      }
    }

    // Parents must exist before reactions attach to them.
    messages += await upsertChatMessages(plainMessages);
    for (const patch of reactionPatches) {
      await patchMessageReactionsByUnipileId({
        conversationId,
        unipileMessageId: patch.unipileMessageId,
        reactions: patch.reactions,
      });
    }
    for (const event of reactionEvents) {
      let attached = false;
      if (event.parentId) {
        attached = await applyReactionToParentMessage({
          conversationId,
          parentUnipileMessageId: event.parentId,
          reaction: {
            value: event.emoji,
            is_sender: event.isSender,
          },
        });
      }
      if (attached) continue;
      // Keep a lightweight row so coaches still see engagement if parent
      // isn't in the last-N sync window — UI renders this as a system line.
      const ok = await upsertChatMessage({
        conversationId,
        coachId: input.coachId,
        channel: input.channel,
        messageId: event.messageId,
        text: formatReactionPreview(event.emoji, { isSender: event.isSender }),
        direction: event.direction,
        createdAt: event.createdAt,
        metadata: {
          chat_id: chatId,
          kind: "reaction_event",
          is_event: true,
          event_type: event.eventType,
          parent_unipile_message_id: event.parentId,
          reaction: event.emoji,
          hidden: true,
        },
      });
      if (ok) messages += 1;
    }

    if (latestAt) {
      await supabaseAdmin
        .from("messaging_conversations")
        .update({
          ...identity,
          ...conversationActivityPatch({
            lastChannel: input.channel,
            lastDirection: latestDirection || "inbound",
            lastMessageAt: latestAt,
            lastPreview: latestPreview,
          }),
        })
        .eq("id", conversationId);
    }

    if (leadInboundSeen && lead?.id) {
      // Any reply stops that person's automatic follow-ups (28 Nov rule).
      if (lead.campaign_id) {
        const { data: updated } = await supabaseAdmin
          .from("linkedin_campaign_leads")
          .update({ status: "replied", next_action_at: null })
          .eq("id", lead.id)
          .neq("status", "replied")
          .select("first_name, last_name")
          .maybeSingle();
        const { cancelOpenSendJobs } = await import("@/lib/unipile/remindQueue");
        await cancelOpenSendJobs(lead.id as string, "Lead replied");
        if (updated) {
          const { fireCoachWatchRulesSafe } = await import(
            "@/lib/coachWatch/fire"
          );
          fireCoachWatchRulesSafe({
            coachId: input.coachId,
            scopeKind: "campaign",
            scopeId: String(lead.campaign_id),
            event: "replied",
            personName: [updated.first_name, updated.last_name]
              .filter(Boolean)
              .join(" "),
          });
        }
      }
    }

    if (inboundSeen) {
      if (leadInboundSeen) {
        await markContactRepliedOnInbound({
          coachId: input.coachId,
          contactId: linkedContactId,
        });
      }
      if (input.channel === "linkedin") {
        // Ava copilot: classify the reply, draft an answer, alert the coach. Never sends.
        const { triageLatestInboundSafe } = await import("@/lib/ava/replyAlert");
        triageLatestInboundSafe({ coachId: input.coachId, conversationId });
      }
    }
  }

  // Leads must match the inbox: link chats the loop skipped as unchanged, and
  // mark leads replied whose chat holds a reply their status missed.
  if (input.channel === "linkedin" && !rateLimited) {
    try {
      const { linkChatsToLeads, markMissedLeadReplies } = await import(
        "@/lib/unipile/leadReplyReconcile"
      );
      await linkChatsToLeads(
        input.coachId,
        items.map((chat) => ({
          chatId: String(chat.id || chat.chat_id || ""),
          providerId: String(chat.attendee_provider_id || "").trim() || null,
        }))
      );
      await markMissedLeadReplies(input.coachId, {
        sinceDays: input.skipUnchanged ? 14 : null,
      });
    } catch (err) {
      console.error("[inboxSync] lead reply reconcile failed", err);
    }
  }

  // Name/photo repair re-asks the provider about the same people, so it
  // runs only on the nightly pass (skipUnchanged off), with time to spare.
  if (
    !input.skipUnchanged &&
    !rateLimited &&
    (!input.deadlineAt || input.deadlineAt - Date.now() > 10_000)
  ) {
    await backfillUnnamedChatIdentities({
      coachId: input.coachId,
      channel: input.channel,
      deadlineAt: input.deadlineAt,
    });
  }

  return {
    chats,
    messages,
    complete: listed.complete && !cutShort && !rateLimited,
    rateLimited,
    error: lastError ?? listed.error,
  };
}

async function syncMailingAccount(input: {
  coachId: string;
  unipileAccountId: string;
  /** Soft visit: list headers only when the API supports it. */
  metaOnly?: boolean;
  /** Epoch ms — stop between threads so a serverless run ends cleanly. */
  deadlineAt?: number;
  maxPages?: number;
  /** Quick sync: only emails dated after this ISO time. */
  after?: string | null;
}): Promise<AccountSyncResult> {
  let chats = 0;
  let messages = 0;
  let cutShort = false;
  let rateLimited = false;
  const listed = await listUnipileEmailsPaged({
    accountId: input.unipileAccountId,
    metaOnly: Boolean(input.metaOnly),
    maxPages: input.maxPages ?? EMAIL_SOFT_PAGES,
    deadlineAt: input.deadlineAt,
    after: input.after ?? null,
  });
  if (!listed.ok) {
    return {
      chats,
      messages,
      complete: false,
      accountMissing: listed.accountMissing,
      disconnected: listed.disconnected,
      rateLimited: listed.rateLimited,
      retryAfterSeconds: listed.retryAfterSeconds,
      error: listed.error,
    };
  }

  const knownContacts = await loadKnownContactIndex(input.coachId);

  const byThread = new Map<string, Array<Record<string, unknown>>>();
  for (const email of listed.items) {
    const id = String(email.id || "");
    if (!id) continue;
    const role = String(email.role || "").toLowerCase();
    if (role === "trash" || role === "spam" || role === "drafts") continue;
    const key = emailThreadKey(
      (email.thread_id as string) || null,
      id
    );
    const list = byThread.get(key) ?? [];
    list.push(email);
    byThread.set(key, list);
  }

  const listedIds = [...byThread.values()]
    .flat()
    .map((email) => String(email.id || ""))
    .filter(Boolean);
  const storedById = new Map<
    string,
    {
      id: string;
      body_text: string | null;
      metadata: Record<string, unknown> | null;
    }
  >();
  if (listedIds.length) {
    const { data: storedRows } = await supabaseAdmin
      .from("messaging_messages")
      .select("id, unipile_message_id, body_text, metadata")
      .eq("coach_id", input.coachId)
      .in("unipile_message_id", listedIds);
    for (const row of storedRows ?? []) {
      const metadata =
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : null;
      storedById.set(String(row.unipile_message_id), {
        id: row.id as string,
        body_text: (row.body_text as string | null) ?? null,
        metadata,
      });
    }
  }
  // v1 gave emails its own id and kept the mailbox's beside it; v2 uses the mailbox's.
  if (listedIds.length && isUnipileV2AccountId(input.unipileAccountId)) {
    const { data: heldRows } = await supabaseAdmin
      .from("messaging_messages")
      .select("id, body_text, metadata")
      .eq("coach_id", input.coachId)
      .eq("channel", "email")
      .in("metadata->>provider_id", listedIds);
    for (const row of heldRows ?? []) {
      const metadata = (row.metadata ?? {}) as Record<string, unknown>;
      const ownId = String(metadata.provider_id ?? "");
      if (storedById.has(ownId)) continue;
      storedById.set(ownId, {
        id: row.id as string,
        body_text: (row.body_text as string | null) ?? null,
        metadata,
      });
    }
  }

  // One lookup for every thread's conversation instead of one per thread.
  const convByThread = new Map<string, { id: string; contact_id: string | null }>();
  const threadKeys = [...byThread.keys()];
  for (let i = 0; i < threadKeys.length; i += 100) {
    const { data: convRows } = await supabaseAdmin
      .from("messaging_conversations")
      .select("id, contact_id, unipile_chat_id")
      .eq("coach_id", input.coachId)
      .in("unipile_chat_id", threadKeys.slice(i, i + 100));
    for (const row of convRows ?? []) {
      convByThread.set(String(row.unipile_chat_id), {
        id: row.id as string,
        contact_id: (row.contact_id as string | null) ?? null,
      });
    }
  }

  // meta_only lists return empty bodies — fetch the full email for new or
  // subject-only rows so Conversations shows the message, not its subject.
  // A confirmed-empty body (calendar RSVP) is marked resolved so it does not
  // consume this budget on every later sync.
  let bodyFetches = 0;
  let bodyBudgetHit = false;
  const emailBody = async (
    email: Record<string, unknown>
  ): Promise<{ text: string; confirmedEmpty: boolean }> => {
    const direct = unipileEmailBodyText(email);
    if (direct) return { text: direct, confirmedEmpty: false };
    if (bodyFetches >= MAX_EMAIL_BODY_FETCHES_PER_SYNC || rateLimited) {
      bodyBudgetHit = true;
      return { text: "", confirmedEmpty: false };
    }
    bodyFetches += 1;
    const full = await getUnipileEmail(
      String(email.id || ""),
      input.unipileAccountId,
      { timeoutMs: ITEM_CALL_TIMEOUT_MS }
    );
    if (isUnipileRateLimited(full)) rateLimited = true;
    if (!full.ok || !full.data) {
      // Gone from the mailbox. Retrying it forever blocks real bodies.
      return { text: "", confirmedEmpty: full.status === 404 };
    }
    const text = unipileEmailBodyText(full.data);
    return { text, confirmedEmpty: !text };
  };

  for (const [threadKey, emails] of byThread) {
    if (input.deadlineAt && Date.now() > input.deadlineAt) {
      cutShort = true;
      break;
    }
    if (rateLimited) break;
    // Every email in this thread is already stored with its body: nothing
    // to do, so skip the per-thread lookups.
    const threadAlreadyStored = emails.every((email) => {
      const stored = storedById.get(String(email.id || ""));
      if (!stored) return false;
      return !emailNeedsBodyFetch({
        bodyText: stored.body_text,
        subject: String(email.subject || "").trim(),
        metadata: stored.metadata,
      });
    });
    if (threadAlreadyStored) continue;
    emails.sort((a, b) => {
      const da = new Date(String(a.date || 0)).getTime();
      const db = new Date(String(b.date || 0)).getTime();
      return da - db;
    });
    const latest = emails[emails.length - 1];
    const from = latest.from_attendee as
      | { display_name?: string; identifier?: string }
      | undefined;
    const to0 = (
      latest.to_attendees as Array<{
        identifier?: string;
        display_name?: string;
      }>
    )?.[0];
    const role = String(latest.role || "").toLowerCase();
    const isSent = role === "sent" || Boolean(latest.is_sender);
    const prospectEmail = isSent
      ? to0?.identifier || null
      : from?.identifier || null;
    const prospectName = mailboxPersonName({
      isSent,
      fromName: from?.display_name,
      toName: to0?.display_name,
    });
    const subject = String(latest.subject || "Email").slice(0, 200);

    let conversationId: string | null = null;
    const existingConv = convByThread.get(threadKey) ?? null;

    const known = matchKnownContact(knownContacts, { email: prospectEmail });
    const linkedContactId =
      (existingConv?.contact_id as string | null) || known?.id || null;
    if (!linkedContactId && !allowlistedEmail(knownContacts, prospectEmail)) {
      // Only sync mail with CRM contacts or people already in the pool.
      continue;
    }

    chats += 1;

    if (existingConv?.id) {
      conversationId = existingConv.id as string;
      await supabaseAdmin
        .from("messaging_conversations")
        .update({
          contact_id: linkedContactId,
          prospect_email: prospectEmail || known?.email || undefined,
          ...(looksLikePersonName(known?.full_name)
            ? { prospect_name: known?.full_name }
            : prospectName
              ? { prospect_name: prospectName }
              : {}),
        })
        .eq("id", conversationId);
    } else {
      const { data: created } = await supabaseAdmin
        .from("messaging_conversations")
        .insert({
          coach_id: input.coachId,
          contact_id: linkedContactId,
          prospect_name:
            (looksLikePersonName(known?.full_name) ? known?.full_name : null) ||
            prospectName ||
            (prospectEmail ? String(prospectEmail).slice(0, 200) : "Email"),
          prospect_email: prospectEmail || known?.email || null,
          subject,
          unipile_chat_id: threadKey,
          unipile_account_id: input.unipileAccountId,
          last_channel: "email",
          last_message_at:
            (latest.date as string) || new Date().toISOString(),
          last_preview: previewOf(
            (latest.body_plain as string) ||
              (latest.subject as string) ||
              ""
          ),
        })
        .select("id")
        .maybeSingle();
      conversationId = (created?.id as string) ?? null;
    }
    if (!conversationId) continue;

    let latestAt: string | null = null;
    let latestPreview: string | null = null;
    let latestDirection: "inbound" | "outbound" | null = null;
    let inboundSeen = false;

    for (const email of emails) {
      const messageId = String(email.id || "");
      if (!messageId) continue;
      const subjectLine = String(email.subject || "").trim();
      const stored = storedById.get(messageId);
      const needsBody = emailNeedsBodyFetch({
        bodyText: stored?.body_text,
        subject: subjectLine,
        metadata: stored?.metadata,
      });
      const fetched = needsBody ? await emailBody(email) : null;
      const body = fetched?.text || stored?.body_text || "";
      const text = body || subjectLine;
      const emailRole = String(email.role || "").toLowerCase();
      const direction =
        emailRole === "sent" || Boolean(email.is_sender)
          ? "outbound"
          : "inbound";
      const createdAt =
        (email.date as string) || new Date().toISOString();

      if (!stored) {
        const ok = await upsertChatMessage({
          conversationId,
          coachId: input.coachId,
          channel: "email",
          messageId,
          text,
          direction,
          createdAt,
          metadata: {
            thread_id: email.thread_id,
            provider_id: email.provider_id,
            subject: email.subject,
            ...(fetched?.confirmedEmpty ? { body_resolved: true } : {}),
          },
        });
        if (ok) messages += 1;
      } else if (stored && needsBody && fetched?.text) {
        await supabaseAdmin
          .from("messaging_messages")
          .update({ body_text: fetched.text })
          .eq("id", stored.id);
      } else if (stored && needsBody && fetched?.confirmedEmpty) {
        await supabaseAdmin
          .from("messaging_messages")
          .update({
            metadata: {
              ...(stored.metadata ?? {}),
              body_resolved: true,
            },
          })
          .eq("id", stored.id);
      }
      if (direction === "inbound") inboundSeen = true;

      if (!latestAt || new Date(createdAt) >= new Date(latestAt)) {
        latestAt = createdAt;
        latestPreview = previewOf(text);
        latestDirection = direction;
      }
    }

    if (latestAt) {
      await supabaseAdmin
        .from("messaging_conversations")
        .update({
          ...conversationActivityPatch({
            lastChannel: "email",
            lastDirection: latestDirection || "inbound",
            lastMessageAt: latestAt,
            lastPreview: latestPreview,
          }),
          subject,
          prospect_email: prospectEmail || undefined,
          ...(prospectName ? { prospect_name: prospectName } : {}),
        })
        .eq("id", conversationId);
    }

    if (inboundSeen) {
      await markContactRepliedOnInbound({
        coachId: input.coachId,
        contactId: linkedContactId,
      });
    }
  }

  // Bodies skipped for budget must be listed again next run, so hold the
  // marker. A body that failed to fetch is left to the nightly check.
  return {
    chats,
    messages,
    complete: listed.complete && !cutShort && !rateLimited && !bodyBudgetHit,
    rateLimited,
    error: listed.error,
  };
}

export type InboxSyncTrigger = "button" | "visit" | "cron" | "nightly" | "other";

/** Per channel: done, more to fetch, must reconnect, provider asked us to wait, or failed. */
export type InboxAccountOutcome =
  | "done"
  | "more"
  | "reconnect"
  | "backoff"
  | "error";

export type InboxSyncResult = {
  chats: number;
  messages: number;
  skipped?: boolean;
  reason?: "no_account" | "cooldown" | "busy";
  /** Oldest finished sync across connected channels (honest "last synced"). */
  last_synced_at?: string | null;
  /** Something is left; calling again carries on from where this stopped. */
  more?: boolean;
  accounts?: Array<{
    provider: string;
    channel: string;
    outcome: InboxAccountOutcome;
  }>;
};

type SyncAccountRow = {
  id: string;
  unipile_account_id: string;
  provider: string;
  last_synced_at: string | null;
  sync_cursor_at: string | null;
  sync_backoff_until: string | null;
};

function accountChannelLabel(provider: string): string {
  const normalized = normalizeUnipileProvider(provider);
  if (isMailingProvider(normalized)) return "email";
  if (isMessagingProvider(normalized)) return providerToAppChannel(normalized);
  return String(provider || "").toLowerCase();
}

function inBackoff(row: SyncAccountRow, now: number): boolean {
  if (!row.sync_backoff_until) return false;
  return new Date(row.sync_backoff_until).getTime() > now;
}

/** Oldest last-finished time across channels that are not waiting out a back-off. */
function oldestSyncedAt(rows: SyncAccountRow[], now: number): string | null {
  let oldest: string | null = null;
  for (const row of rows) {
    if (inBackoff(row, now)) continue;
    const at = row.last_synced_at;
    if (!at) return null;
    if (!oldest || new Date(at) < new Date(oldest)) oldest = at;
  }
  return oldest;
}

async function logSyncRun(row: {
  coachId: string;
  accountId: string;
  provider: string;
  trigger: InboxSyncTrigger;
  startedAt: number;
  complete: boolean;
  chats: number;
  messages: number;
  outcome: InboxAccountOutcome;
  error?: string | null;
}) {
  const finished = Date.now();
  const { error } = await supabaseAdmin.from("inbox_sync_runs").insert({
    coach_id: row.coachId,
    account_id: row.accountId,
    provider: row.provider,
    trigger: row.trigger,
    started_at: new Date(row.startedAt).toISOString(),
    finished_at: new Date(finished).toISOString(),
    duration_ms: finished - row.startedAt,
    complete: row.complete,
    chats: row.chats,
    messages: row.messages,
    outcome: row.outcome,
    error: row.error ? String(row.error).slice(0, 500) : null,
  });
  if (error) console.error("inbox sync run log:", error.message);
}

async function syncOneAccount(input: {
  coachId: string;
  account: SyncAccountRow;
  trigger: InboxSyncTrigger;
  force: boolean;
  deep: boolean;
  priorityChatIds?: string[];
  deadlineAt: number;
}): Promise<{
  chats: number;
  messages: number;
  outcome: InboxAccountOutcome;
}> {
  const { account } = input;
  const provider = normalizeUnipileProvider(account.provider);
  const startedAt = Date.now();

  if (inBackoff(account, startedAt)) {
    return { chats: 0, messages: 0, outcome: "backoff" };
  }
  // v2 tells us about messages as they happen and caps how often a LinkedIn
  // inbox can be read, so the hourly run only looks every few hours.
  if (
    input.trigger === "cron" &&
    provider === "LINKEDIN" &&
    isUnipileV2AccountId(account.unipile_account_id) &&
    account.last_synced_at &&
    startedAt - Date.parse(account.last_synced_at) < V2_LINKEDIN_POLL_MS
  ) {
    return { chats: 0, messages: 0, outcome: "done" };
  }

  // Quick sync: only what changed since the marker, minus an overlap.
  // First-ever or nightly deep pass: newest pages, no date filter.
  const after =
    !input.deep && account.sync_cursor_at
      ? new Date(
          new Date(account.sync_cursor_at).getTime() - SYNC_OVERLAP_MS
        ).toISOString()
      : null;
  const softVisit = !input.force;

  let result: AccountSyncResult = { chats: 0, messages: 0, complete: false };
  let thrown: string | null = null;
  try {
    if (isMailingProvider(provider)) {
      // Headers only: full bodies in a list page are slow (seen 19s/page);
      // bodies for new emails are fetched one by one, capped per run.
      result = await syncMailingAccount({
        coachId: input.coachId,
        unipileAccountId: account.unipile_account_id,
        metaOnly: true,
        deadlineAt: input.deadlineAt,
        maxPages: after ? EMAIL_FORCE_PAGES : EMAIL_SOFT_PAGES,
        after,
      });
    } else if (isMessagingProvider(provider)) {
      // Without a marker (first sync, nightly pass) only chats that look
      // newer than ours get their messages pulled, whatever the trigger, so
      // the run always fits the time budget and can finish.
      result = await syncMessagingAccount({
        coachId: input.coachId,
        unipileAccountId: account.unipile_account_id,
        channel: providerToAppChannel(provider),
        includeMessages: true,
        messagesOnlyIfStale: true,
        maxLinkedInPairResolves: softVisit ? 3 : undefined,
        priorityChatIds: input.priorityChatIds,
        deadlineAt: input.deadlineAt,
        maxPages: after ? CHAT_FORCE_PAGES + 1 : CHAT_SOFT_PAGES,
        after,
        skipUnchanged: !input.deep,
      });
    } else {
      result = { chats: 0, messages: 0, complete: true };
    }
  } catch (err) {
    thrown = err instanceof Error ? err.message : String(err);
    console.error("unipile inbox sync account failed:", {
      coachId: input.coachId,
      accountId: account.id,
      error: thrown,
    });
  }

  let outcome: InboxAccountOutcome;
  const nowIso = new Date().toISOString();
  if (result.accountMissing) {
    outcome = "reconnect";
    const { handleUnipileAccountStatusEvent } = await import(
      "@/lib/unipile/webhookHandlers"
    );
    await handleUnipileAccountStatusEvent({
      account_id: account.unipile_account_id,
      event: "DELETED",
    });
  } else if (result.disconnected) {
    // Leave the account row alone (other parts, e.g. calendar, may still
    // work); the coach sees "needs reconnecting" and admin sees it as stale.
    outcome = "reconnect";
    await supabaseAdmin
      .from("linkedin_outreach_accounts")
      .update({
        last_sync_error: (result.error || "Disconnected.").slice(0, 500),
      })
      .eq("id", account.id);
  } else if (result.rateLimited) {
    outcome = "backoff";
    await supabaseAdmin
      .from("linkedin_outreach_accounts")
      .update({
        sync_backoff_until: new Date(
          Date.now() + (result.retryAfterSeconds ? result.retryAfterSeconds * 1000 : RATE_LIMIT_BACKOFF_MS)
        ).toISOString(),
        last_sync_error: (result.error || "Provider asked us to slow down.").slice(0, 500),
      })
      .eq("id", account.id);
  } else if (thrown) {
    outcome = "error";
    await supabaseAdmin
      .from("linkedin_outreach_accounts")
      .update({ last_sync_error: thrown.slice(0, 500) })
      .eq("id", account.id);
  } else if (result.complete) {
    outcome = "done";
    // Marker = when this run started, so anything arriving mid-run is
    // picked up next time (plus the overlap).
    await supabaseAdmin
      .from("linkedin_outreach_accounts")
      .update({
        last_synced_at: nowIso,
        last_sync_finished_at: nowIso,
        sync_cursor_at: new Date(startedAt).toISOString(),
        last_sync_error: null,
      })
      .eq("id", account.id);
  } else {
    outcome = "more";
    if (result.error) {
      await supabaseAdmin
        .from("linkedin_outreach_accounts")
        .update({ last_sync_error: result.error.slice(0, 500) })
        .eq("id", account.id);
    }
  }

  await logSyncRun({
    coachId: input.coachId,
    accountId: account.id,
    provider: account.provider,
    trigger: input.trigger,
    startedAt,
    complete: outcome === "done",
    chats: result.chats,
    messages: result.messages,
    outcome,
    error: thrown || result.error || null,
  });

  return { chats: result.chats, messages: result.messages, outcome };
}

/**
 * Pull Unipile chats (LI/WA/IG/Messenger) and emails (Gmail/Outlook) into
 * messaging_* for this coach.
 *
 * Never runs past `deadlineAt` (default 40s from now): each channel stops
 * between provider calls, keeps its marker, and reports `more` so the caller
 * can carry on. One run per coach at a time (lock). Channels run side by side.
 */
export async function syncUnipileInboxForCoach(
  coachId: string,
  options?: {
    force?: boolean;
    minIntervalMs?: number;
    priorityChatIds?: string[];
    deadlineAt?: number;
    trigger?: InboxSyncTrigger;
    /** Nightly safety net: ignore markers and re-read the newest pages. */
    deep?: boolean;
  }
): Promise<InboxSyncResult> {
  const { data } = await supabaseAdmin
    .from("linkedin_outreach_accounts")
    .select(
      "id, unipile_account_id, provider, last_synced_at, sync_cursor_at, sync_backoff_until"
    )
    .eq("coach_id", coachId)
    .eq("status", "OK");
  const accounts = (data ?? []) as SyncAccountRow[];

  if (!accounts.length) {
    return {
      chats: 0,
      messages: 0,
      skipped: true,
      reason: "no_account",
      last_synced_at: null,
    };
  }

  const now = Date.now();
  const lastSyncedAt = oldestSyncedAt(accounts, now);
  const deadlineAt = options?.deadlineAt ?? now + DEFAULT_SYNC_BUDGET_MS;
  const trigger = options?.trigger ?? "other";

  const minIntervalMs =
    options?.minIntervalMs ??
    (options?.force ? 60_000 : UNIPILE_INBOX_SOFT_SYNC_MS);
  const allInBackoff = accounts.every((row) => inBackoff(row, now));
  const withinCooldown =
    allInBackoff ||
    (lastSyncedAt !== null &&
      now - new Date(lastSyncedAt).getTime() < minIntervalMs);

  // Synced moments ago: nothing to do (no lock needed). Missing names and
  // photos are repaired by the nightly pass, not on every page open.
  if (withinCooldown) {
    return {
      chats: 0,
      messages: 0,
      skipped: true,
      reason: "cooldown",
      last_synced_at: lastSyncedAt,
    };
  }

  const holder = crypto.randomUUID();
  const { data: gotLock, error: lockError } = await supabaseAdmin.rpc(
    "try_inbox_sync_lock",
    {
      p_coach_id: coachId,
      p_holder: holder,
      p_ttl_seconds:
        Math.max(0, Math.ceil((deadlineAt - now) / 1000)) +
        SYNC_LOCK_SLACK_SECONDS,
    }
  );
  if (lockError) {
    // Lock table unavailable: run anyway rather than never syncing.
    console.error("inbox sync lock:", lockError.message);
  } else if (!gotLock) {
    return {
      chats: 0,
      messages: 0,
      skipped: true,
      reason: "busy",
      last_synced_at: lastSyncedAt,
    };
  }

  try {
    const results = await Promise.all(
      accounts.map(async (account) => {
        const r = await syncOneAccount({
          coachId,
          account,
          trigger,
          force: Boolean(options?.force),
          deep: Boolean(options?.deep),
          priorityChatIds: options?.priorityChatIds,
          deadlineAt,
        });
        return { account, ...r };
      })
    );

    const { data: after } = await supabaseAdmin
      .from("linkedin_outreach_accounts")
      .select(
        "id, unipile_account_id, provider, last_synced_at, sync_cursor_at, sync_backoff_until"
      )
      .eq("coach_id", coachId)
      .eq("status", "OK");

    return {
      chats: results.reduce((sum, r) => sum + r.chats, 0),
      messages: results.reduce((sum, r) => sum + r.messages, 0),
      last_synced_at: oldestSyncedAt(
        (after ?? []) as SyncAccountRow[],
        Date.now()
      ),
      more: results.some((r) => r.outcome === "more" || r.outcome === "error"),
      accounts: results.map((r) => ({
        provider: r.account.provider,
        channel: accountChannelLabel(r.account.provider),
        outcome: r.outcome,
      })),
    };
  } finally {
    if (!lockError) {
      await supabaseAdmin.rpc("release_inbox_sync_lock", {
        p_coach_id: coachId,
        p_holder: holder,
      });
    }
  }
}

/** @deprecated Alias — multi-channel sync. */
export async function syncLinkedInInboxForCoach(
  coachId: string,
  options?: Parameters<typeof syncUnipileInboxForCoach>[1]
) {
  return syncUnipileInboxForCoach(coachId, options);
}

export async function replyUnipileConversation(input: {
  coachId: string;
  conversationId: string;
  text: string;
  channel?: string;
  /** Force a specific Unipile mailbox/chat account (e.g. Gmail vs Outlook). */
  accountId?: string | null;
  attachments?: Array<{ blob: Blob; filename: string; mime?: string }>;
  voiceMessage?: { blob: Blob; filename: string; mime?: string };
  videoMessage?: { blob: Blob; filename: string; mime?: string };
  /** Already-uploaded storage refs (e.g. scheduled send). Skips re-upload. */
  attachmentMeta?: Array<{
    path: string;
    mime: string;
    size: number;
    filename: string;
    kind?: "file" | "voice" | "video";
  }>;
}) {
  const text = input.text.trim();
  const rawAttachments = input.attachments ?? [];
  const existingMeta = input.attachmentMeta ?? [];
  const hasVoice = Boolean(input.voiceMessage);
  const hasVideo = Boolean(input.videoMessage);
  if (
    !text &&
    rawAttachments.length === 0 &&
    existingMeta.length === 0 &&
    !hasVoice &&
    !hasVideo
  ) {
    throw new Error("Message is empty.");
  }

  const { data: conv } = await supabaseAdmin
    .from("messaging_conversations")
    .select(
      "id, coach_id, unipile_chat_id, unipile_account_id, contact_id, prospect_email, prospect_phone, prospect_linkedin_url, subject, last_channel"
    )
    .eq("id", input.conversationId)
    .eq("coach_id", input.coachId)
    .maybeSingle();
  if (!conv) throw new Error("Conversation not found.");

  const channel = (
    input.channel ||
    conv.last_channel ||
    "linkedin"
  ).toLowerCase() as UnipileAppChannel;

  if (channel === "email") {
    if (rawAttachments.length || existingMeta.length || hasVoice || hasVideo) {
      throw new Error("Email attachments are not supported yet.");
    }
    if (!text) throw new Error("Message is empty.");
    const preferredAccountId = input.accountId?.trim() || null;
    if (
      preferredAccountId &&
      preferredAccountId !== conv.unipile_account_id
    ) {
      conv.unipile_account_id = preferredAccountId;
      await supabaseAdmin
        .from("messaging_conversations")
        .update({ unipile_account_id: preferredAccountId })
        .eq("id", conv.id);
    }
    if (!conv.unipile_account_id) {
      const accountId = await resolveAccountIdForChannel(input.coachId, "email");
      if (accountId) {
        conv.unipile_account_id = accountId;
        await supabaseAdmin
          .from("messaging_conversations")
          .update({ unipile_account_id: accountId })
          .eq("id", conv.id);
      }
    }
    if (!conv.unipile_account_id) {
      throw new Error("This conversation is not linked to a connected mailbox.");
    }
    const to = (conv.prospect_email || "").trim();
    if (!to) throw new Error("No recipient email on this conversation.");

    const { data: lastMsg } = await supabaseAdmin
      .from("messaging_messages")
      .select("unipile_message_id, metadata")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const replyTo = emailReplyId(conv.unipile_account_id as string, lastMsg);

    const res = await sendCoachEmail(input.coachId, {
      account_id: conv.unipile_account_id as string,
      to: [{ identifier: to }],
      subject: conv.subject
        ? conv.subject.startsWith("Re:")
          ? conv.subject
          : `Re: ${conv.subject}`
        : undefined,
      body: text.replace(/\n/g, "<br/>"),
      reply_to: replyTo,
    });
    if (!res.ok) throw new Error(res.error || "Email send failed.");

    const { data: msg, error } = await supabaseAdmin
      .from("messaging_messages")
      .insert({
        conversation_id: conv.id,
        coach_id: input.coachId,
        channel: "email",
        direction: "outbound",
        status: "accepted",
        body_text: text,
        unipile_message_id: res.data?.tracking_id ?? null,
        metadata: {
          provider_id: res.data?.provider_id,
          via: "unipile",
          account_id: conv.unipile_account_id,
        },
      })
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);

    await supabaseAdmin
      .from("messaging_conversations")
      .update({
        ...conversationActivityPatch({
          lastChannel: "email",
          lastDirection: "outbound",
          lastMessageAt: new Date().toISOString(),
          lastPreview: previewOf(text),
        }),
        unipile_account_id: conv.unipile_account_id,
      })
      .eq("id", conv.id);

    return msg;
  }

  if (!conv.unipile_chat_id) {
    if (rawAttachments.length || existingMeta.length || hasVoice || hasVideo) {
      throw new Error(
        "Send the first message as text. You can attach files on the next one."
      );
    }
    if (!text) throw new Error("Message is empty.");
    const started = await startFirstUnipileMessage({
      coachId: input.coachId,
      conversationId: conv.id as string,
      channel,
      text,
      contactId: (conv.contact_id as string | null) ?? null,
      prospectPhone: (conv.prospect_phone as string | null) ?? null,
      prospectLinkedInUrl:
        (conv.prospect_linkedin_url as string | null) ?? null,
      unipileAccountId: (conv.unipile_account_id as string | null) ?? null,
    });
    conv.unipile_chat_id = started.chatId;
    conv.unipile_account_id = started.accountId;

    const { data: firstMsg, error: firstErr } = await supabaseAdmin
      .from("messaging_messages")
      .insert({
        conversation_id: conv.id,
        coach_id: input.coachId,
        channel,
        direction: "outbound",
        status: "accepted",
        body_text: text,
        unipile_message_id: started.messageId,
        metadata: { chat_id: started.chatId, via: "unipile_start" },
      })
      .select("*")
      .maybeSingle();
    if (firstErr) throw new Error(firstErr.message);

    await supabaseAdmin
      .from("messaging_conversations")
      .update({
        ...conversationActivityPatch({
          lastChannel: channel,
          lastDirection: "outbound",
          lastMessageAt: new Date().toISOString(),
          lastPreview: previewOf(text),
        }),
      })
      .eq("id", conv.id);

    if (channel === "whatsapp") {
      await liftWhatsAppImportBlock({
        coachId: input.coachId,
        contactId: (conv.contact_id as string | null) ?? null,
        phone: (conv.prospect_phone as string | null) ?? null,
      });
    }

    return firstMsg;
  }

  const attachmentMeta: MessagingAttachmentMeta[] = [];
  const unipileFiles: Array<{ blob: Blob; filename: string }> = [];
  let voicePayload: { blob: Blob; filename: string } | undefined;
  let videoPayload: { blob: Blob; filename: string } | undefined;

  if (existingMeta.length) {
    for (const meta of existingMeta) {
      attachmentMeta.push(meta);
      const [file] = await downloadMessagingAttachments([meta]);
      if (!file) continue;
      if (meta.kind === "voice" || meta.mime.startsWith("audio/")) {
        voicePayload = file;
      } else if (meta.kind === "video" || meta.mime.startsWith("video/")) {
        // LinkedIn uses video_message; WhatsApp prefers attachments.
        if (channel === "whatsapp") {
          unipileFiles.push(file);
        } else {
          videoPayload = file;
        }
      } else {
        unipileFiles.push(file);
      }
    }
  } else {
    for (const file of rawAttachments) {
      const meta = await uploadMessagingAttachment({
        coachId: input.coachId,
        conversationId: conv.id as string,
        blob: file.blob,
        filename: file.filename,
        mime: file.mime || file.blob.type || "application/octet-stream",
        kind: "file",
      });
      attachmentMeta.push(meta);
      unipileFiles.push({ blob: file.blob, filename: meta.filename });
    }
    if (input.voiceMessage) {
      const meta = await uploadMessagingAttachment({
        coachId: input.coachId,
        conversationId: conv.id as string,
        blob: input.voiceMessage.blob,
        filename: input.voiceMessage.filename,
        mime:
          input.voiceMessage.mime ||
          input.voiceMessage.blob.type ||
          "audio/webm",
        kind: "voice",
      });
      attachmentMeta.push(meta);
      voicePayload = {
        blob: input.voiceMessage.blob,
        filename: meta.filename,
      };
    }
    if (input.videoMessage) {
      const meta = await uploadMessagingAttachment({
        coachId: input.coachId,
        conversationId: conv.id as string,
        blob: input.videoMessage.blob,
        filename: input.videoMessage.filename,
        mime:
          input.videoMessage.mime ||
          input.videoMessage.blob.type ||
          "video/mp4",
        kind: "video",
      });
      attachmentMeta.push(meta);
      if (channel === "whatsapp") {
        unipileFiles.push({
          blob: input.videoMessage.blob,
          filename: meta.filename,
        });
      } else {
        videoPayload = {
          blob: input.videoMessage.blob,
          filename: meta.filename,
        };
      }
    }
  }

  const res = await sendUnipileChatMessage({
    chat_id: conv.unipile_chat_id as string,
    text: text || undefined,
    account_id: (conv.unipile_account_id as string) || undefined,
    attachments: unipileFiles.length ? unipileFiles : undefined,
    voice_message: voicePayload,
    video_message: videoPayload,
  });
  if (!res.ok) {
    if (res.status === 415) {
      throw new Error(
        res.error ||
          "That media type isn’t supported on this channel. Try an image, PDF, or shorter voice note."
      );
    }
    throw new Error(res.error || "Send failed.");
  }

  const voiceOrVideo = attachmentMeta.find(
    (a) => a.kind === "voice" || a.kind === "video"
  );
  const preview =
    previewOf(text) ||
    (voiceOrVideo?.kind === "voice"
      ? "🎤 Voice note"
      : voiceOrVideo?.kind === "video"
        ? "🎬 Video"
        : attachmentMeta[0]
          ? `📎 ${attachmentMeta[0].filename}`
          : "Attachment");

  const { data: msg, error } = await supabaseAdmin
    .from("messaging_messages")
    .insert({
      conversation_id: conv.id,
      coach_id: input.coachId,
      channel,
      direction: "outbound",
      status: "accepted",
      body_text: text || null,
      unipile_message_id: res.data?.message_id ?? null,
      metadata: {
        chat_id: conv.unipile_chat_id,
        ...(attachmentMeta.length ? { attachments: attachmentMeta } : {}),
      },
    })
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);

  await supabaseAdmin
    .from("messaging_conversations")
    .update({
      ...conversationActivityPatch({
        lastChannel: channel,
        lastDirection: "outbound",
        lastMessageAt: new Date().toISOString(),
        lastPreview: preview,
      }),
    })
    .eq("id", conv.id);

  if (channel === "whatsapp") {
    await liftWhatsAppImportBlock({
      coachId: input.coachId,
      contactId: (conv.contact_id as string | null) ?? null,
      phone: (conv.prospect_phone as string | null) ?? null,
    });
  }

  return msg;
}

export async function replyLinkedInConversation(input: {
  coachId: string;
  conversationId: string;
  text: string;
}) {
  return replyUnipileConversation({ ...input, channel: "linkedin" });
}
