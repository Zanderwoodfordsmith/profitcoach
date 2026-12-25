/**
 * Zander's and Pam's own WhatsApp in Support (18 Nov 2026).
 *
 * Each BCA admin can link their own WhatsApp. The one hard rule: a chat is
 * only read when it is one-to-one with a number that matches exactly one
 * coach's profile phone. Everything else (family, friends, prospects, groups,
 * each other) is skipped before anything is stored.
 *
 * Coach messages land in a Support chat for that coach and that phone: the chat
 * BCA last sent a WhatsApp from on it (within a week), else the coach's
 * "WhatsApp with Pam" chat. Zander's and Pam's chats with a coach never mix (7 Dec).
 */
import { phoneMatchKey } from "@/lib/messaging/knownContacts";
import {
  extractReactionEmoji,
  isUnipileReactionEvent,
  parseUnipileMessageFlags,
} from "@/lib/messaging/messageReactions";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { coachLastReadAfterWhatsAppSeen, supportChatOpenedByBca } from "@/lib/support/tickets";
import { supportComposerFallbackBody } from "@/lib/support/supportTicketMedia";
import { couldBeBlast, undoBlastStatus } from "@/lib/support/whatsappBlasts";
import { isDoneReaction, reactionFromBca, reactionFromBcaOnMessage } from "@/lib/support/whatsappTickRules";
import { transcribeAudio } from "@/lib/support/voiceTranscript";
import { voiceNoteAsM4a } from "@/lib/support/voiceNoteM4a";
import {
  SUPPORT_MAX_VIDEO_BYTES,
  SUPPORT_REPLY_MEDIA_MAX,
  maxBytesForCommunityPostMime,
  mediaKindForMime,
  resolveMediaMimeFromName,
  storageExtForMime,
  type CommunityPostMediaItem,
} from "@/lib/communityPostMedia";
import { takeOverOnV2 } from "@/lib/unipile/v2/switchAccount";
import { randomUUID } from "crypto";
import {
  createHostedAuthLink,
  deleteUnipileAccount,
  downloadUnipileMessageAttachment,
  getUnipileAccount,
  getUnipileChat,
  getUnipileMessage,
  getUnipileDsn,
  isUnipileConfigured,
  listUnipileChatMessages,
  listUnipileChats,
  reactUnipileMessage,
  sendUnipileChatMessage,
  startUnipileChat,
  type UnipileMessageRef,
} from "@/lib/unipile/client";
import { listLiveUnipileAccounts } from "@/lib/unipile/liveAccounts";
import { whatsAppChatPhone } from "@/lib/unipile/whatsappIdentity";

export const SUPPORT_WHATSAPP_NOTIFY_PREFIX = "support-whatsapp";

/** A coach reply within this long of BCA's last WhatsApp goes to that chat. */
const FOLLOW_LAST_SENT_MS = 7 * 24 * 60 * 60 * 1000;
/** First import after linking: this many days back. */
export const SUPPORT_WHATSAPP_HISTORY_DAYS = 14;
/** Imported chats whose last message is older than this start as Done. */
const IMPORT_QUIET_MS = 3 * 24 * 60 * 60 * 1000;

export type SupportWhatsAppLine = {
  id: string;
  admin_id: string;
  unipile_account_id: string;
  phone: string | null;
  status: string;
  display_name: string | null;
  last_synced_at: string | null;
};

const LINE_SELECT =
  "id, admin_id, unipile_account_id, phone, status, display_name, last_synced_at";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSupportWhatsAppNotifyName(name: string): boolean {
  return name.trim().toLowerCase().startsWith(`${SUPPORT_WHATSAPP_NOTIFY_PREFIX}:`);
}

export function adminIdFromSupportWhatsAppNotifyName(name: string): string | null {
  const id = name.trim().slice(SUPPORT_WHATSAPP_NOTIFY_PREFIX.length + 1).trim();
  return UUID.test(id) ? id : null;
}

// ---------------------------------------------------------------------------
// Lines (one per admin)
// ---------------------------------------------------------------------------

export async function listSupportWhatsAppLines(): Promise<SupportWhatsAppLine[]> {
  const { data, error } = await supabaseAdmin
    .from("support_whatsapp_lines")
    .select(LINE_SELECT);
  if (error) throw new Error(error.message);
  return (data ?? []) as SupportWhatsAppLine[];
}

export async function supportWhatsAppLineForAdmin(
  adminId: string
): Promise<SupportWhatsAppLine | null> {
  const { data, error } = await supabaseAdmin
    .from("support_whatsapp_lines")
    .select(LINE_SELECT)
    .eq("admin_id", adminId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SupportWhatsAppLine | null) ?? null;
}

export async function supportWhatsAppLineForUnipileAccount(
  unipileAccountId: string | null | undefined
): Promise<SupportWhatsAppLine | null> {
  const id = String(unipileAccountId || "").trim();
  if (!id) return null;
  const { data, error } = await supabaseAdmin
    .from("support_whatsapp_lines")
    .select(LINE_SELECT)
    .eq("unipile_account_id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SupportWhatsAppLine | null) ?? null;
}

function accountStatus(raw: Record<string, unknown> | null | undefined): string {
  const sources = raw?.sources as Array<{ status?: string }> | undefined;
  const s = String(sources?.[0]?.status || raw?.status || "OK").toUpperCase();
  return ["OK", "CONNECTING", "CREDENTIALS", "STOPPED", "ERROR"].includes(s) ? s : "OK";
}

function phoneOfAccount(raw: Record<string, unknown>): string | null {
  const params = raw.connection_params as { im?: { phone_number?: string } } | undefined;
  return (
    phoneMatchKey(params?.im?.phone_number ?? null) ||
    phoneMatchKey(typeof raw.name === "string" ? raw.name : null)
  );
}

export async function createSupportWhatsAppConnectLink(
  adminId: string,
  appBase: string
): Promise<{ url: string }> {
  if (!isUnipileConfigured()) throw new Error("Unipile is not configured.");
  const existing = await supportWhatsAppLineForAdmin(adminId);
  const result = await createHostedAuthLink({
    type: existing ? "reconnect" : "create",
    apiUrl: getUnipileDsn(),
    expiresOn: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    providers: ["WHATSAPP"],
    name: `${SUPPORT_WHATSAPP_NOTIFY_PREFIX}:${adminId}`,
    success_redirect_url: `${appBase}/admin/support?tab=settings&whatsapp=connected`,
    failure_redirect_url: `${appBase}/admin/support?tab=settings&whatsapp=failed`,
    notify_url: `${appBase}/api/unipile/notify`,
    bypass_success_screen: true,
    ...(existing ? { reconnect_account: existing.unipile_account_id, moves_to_v2: true } : {}),
  });
  if (!result.ok || !result.data?.url) {
    throw new Error(result.error || "Could not create a WhatsApp connect link.");
  }
  return { url: result.data.url };
}

export async function upsertSupportWhatsAppLine(input: {
  unipileAccountId: string;
  adminId: string;
}): Promise<SupportWhatsAppLine> {
  const got = await getUnipileAccount(input.unipileAccountId);
  const raw = (got.data ?? { id: input.unipileAccountId }) as Record<string, unknown>;
  const existing = await supportWhatsAppLineForAdmin(input.adminId);
  // Scanned again on v2: its chats move over, and the v1 link stays as the way back.
  const moved = await takeOverOnV2(existing?.unipile_account_id, input.unipileAccountId);
  if (existing && !moved && existing.unipile_account_id !== input.unipileAccountId) {
    await deleteUnipileAccount(existing.unipile_account_id).catch(() => null);
  }
  const { data, error } = await supabaseAdmin
    .from("support_whatsapp_lines")
    .upsert(
      {
        admin_id: input.adminId,
        unipile_account_id: input.unipileAccountId,
        phone: phoneOfAccount(raw),
        status: accountStatus(got.ok ? raw : null),
        display_name: typeof raw.name === "string" ? raw.name : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "admin_id" }
    )
    .select(LINE_SELECT)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not save the WhatsApp line.");
  return data as SupportWhatsAppLine;
}

/**
 * Localhost: Unipile cannot reach notify_url, so after the redirect we claim
 * the WhatsApp account this admin just linked (newest, made in the last
 * 30 minutes, not owned by a coach or another line).
 */
export async function claimSupportWhatsAppFromUnipile(
  adminId: string
): Promise<SupportWhatsAppLine | null> {
  const listed = await listLiveUnipileAccounts();
  if (!listed.ok) throw new Error(listed.error || "Could not list Unipile accounts.");
  const [{ data: coachRows }, { data: platformRows }, { data: lineRows }] = await Promise.all([
    supabaseAdmin.from("linkedin_outreach_accounts").select("unipile_account_id"),
    supabaseAdmin.from("platform_unipile_accounts").select("unipile_account_id"),
    supabaseAdmin.from("support_whatsapp_lines").select("unipile_account_id"),
  ]);
  const taken = new Set(
    [...(coachRows ?? []), ...(platformRows ?? []), ...(lineRows ?? [])].map(
      (r) => r.unipile_account_id as string
    )
  );
  const cutoff = Date.now() - 30 * 60 * 1000;
  const fresh = (listed.data?.items ?? [])
    .filter((item) => {
      const rec = item as unknown as Record<string, unknown>;
      if (!item?.id || taken.has(item.id)) return false;
      if (String(rec.type || "").toUpperCase() !== "WHATSAPP") return false;
      const created = Date.parse(String(rec.created_at || ""));
      return Number.isFinite(created) && created >= cutoff;
    })
    .sort(
      (a, b) =>
        Date.parse(String((b as unknown as Record<string, unknown>).created_at)) -
        Date.parse(String((a as unknown as Record<string, unknown>).created_at))
    );
  const chosen = fresh[0];
  if (!chosen) return null;
  return upsertSupportWhatsAppLine({ unipileAccountId: chosen.id, adminId });
}

export async function refreshSupportWhatsAppLineStatus(
  line: SupportWhatsAppLine
): Promise<SupportWhatsAppLine> {
  const got = await getUnipileAccount(line.unipile_account_id);
  const status = got.ok
    ? accountStatus(got.data as unknown as Record<string, unknown>)
    : got.status === 404
      ? "ERROR"
      : line.status;
  if (status === line.status) return line;
  await supabaseAdmin
    .from("support_whatsapp_lines")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", line.id);
  return { ...line, status };
}

export async function disconnectSupportWhatsApp(adminId: string): Promise<void> {
  const line = await supportWhatsAppLineForAdmin(adminId);
  if (!line) return;
  const remote = await deleteUnipileAccount(line.unipile_account_id);
  if (!remote.ok && remote.status !== 404) {
    throw new Error(remote.error || "Could not unlink WhatsApp.");
  }
  const { error } = await supabaseAdmin
    .from("support_whatsapp_lines")
    .delete()
    .eq("id", line.id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// The one rule: only a coach's number, one-to-one
// ---------------------------------------------------------------------------

type CoachIndex = {
  /** phone key → coach id, only numbers that belong to exactly one coach. */
  byPhone: Map<string, string>;
  /** BCA's own linked numbers: never a coach chat (e.g. Zander ↔ Pam). */
  linePhones: Set<string>;
};

export async function loadCoachPhoneIndex(): Promise<CoachIndex> {
  const counts = new Map<string, string[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, phone")
      .eq("role", "coach")
      .not("phone", "is", null)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const key = phoneMatchKey(row.phone as string | null);
      if (!key) continue;
      counts.set(key, [...(counts.get(key) ?? []), row.id as string]);
    }
    if (!data || data.length < 1000) break;
  }
  const lines = await listSupportWhatsAppLines();
  const linePhones = new Set(lines.map((l) => l.phone).filter((p): p is string => Boolean(p)));
  const byPhone = new Map<string, string>();
  for (const [key, ids] of counts) {
    if (ids.length === 1 && !linePhones.has(key)) byPhone.set(key, ids[0]!);
  }
  return { byPhone, linePhones };
}

/** The coach a Unipile chat is with, or null (group, unknown, BCA's own number). */
export function coachIdForChat(
  chat: Record<string, unknown>,
  index: CoachIndex
): string | null {
  const digits = whatsAppChatPhone(chat); // null for groups
  if (!digits || index.linePhones.has(digits)) return null;
  return index.byPhone.get(digits) ?? null;
}

// ---------------------------------------------------------------------------
// Bringing messages in
// ---------------------------------------------------------------------------

type IncomingFile = {
  id: string;
  mime: string;
  name: string | null;
  size: number | null;
};

type IncomingMessage = {
  id: string;
  /** The chat it is in: Unipile's newer version needs it to fetch the files. */
  chatId: string;
  text: string;
  isSender: boolean;
  createdAt: string;
  hasFiles: boolean;
  files: IncomingFile[];
};

function messageFromUnipile(raw: Record<string, unknown>): IncomingMessage | null {
  const id = String(raw.id || raw.message_id || "").trim();
  if (!id) return null;
  const flags = parseUnipileMessageFlags(raw);
  if (isUnipileReactionEvent(flags) || flags.isEvent || flags.hidden) return null;
  const attachments = Array.isArray(raw.attachments) ? raw.attachments : [];
  if (!flags.text && attachments.length === 0) return null;
  // WhatsApp's album header (sent before a group of pictures) comes through as
  // Unipile's placeholder line; the pictures follow as their own messages.
  if (attachments.length === 0 && /^-- Unipile cannot display this type of message/i.test(flags.text.trim())) {
    return null;
  }
  const stamp = String(raw.timestamp || raw.date || "").trim();
  const parsed = stamp ? Date.parse(stamp) : NaN;
  return {
    id,
    chatId: String(raw.chat_id || "").trim(),
    text: flags.text,
    isSender: Boolean(raw.is_sender),
    createdAt: Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString(),
    hasFiles: attachments.length > 0,
    files: attachments
      .map((a) => (a && typeof a === "object" ? (a as Record<string, unknown>) : null))
      .filter((a): a is Record<string, unknown> => Boolean(a))
      .filter((a) => !a.unavailable && !a.sticker)
      .map((a) => ({
        id: String(a.id || "").trim(),
        mime: String(a.mimetype || a.mime_type || "").trim(),
        name: typeof a.file_name === "string" && a.file_name.trim() ? a.file_name.trim() : null,
        size: typeof a.file_size === "number" ? a.file_size : null,
      }))
      .filter((f) => f.id),
  };
}

/**
 * Copy a WhatsApp message's photos, voice notes, videos and documents into
 * Support storage so they show in the chat. Files we can't copy are skipped.
 */
async function importWhatsAppFiles(
  accountId: string,
  msg: IncomingMessage,
  ownerId: string
): Promise<CommunityPostMediaItem[]> {
  const media: CommunityPostMediaItem[] = [];
  for (const file of msg.files.slice(0, 5)) {
    const listedMime = file.mime.split(";")[0]!.trim().toLowerCase();
    const listedType = resolveMediaMimeFromName(file.name || "", listedMime) || "image/jpeg";
    const maxBytes =
      mediaKindForMime(listedType) === "video" ? SUPPORT_MAX_VIDEO_BYTES : maxBytesForCommunityPostMime(listedType);
    if (file.size && file.size > maxBytes) continue;
    // A voice note can still be uploading when the webhook fires: wait and try again.
    const download = () =>
      downloadUnipileMessageAttachment({
        account_id: accountId,
        chat_id: msg.chatId,
        message_id: msg.id,
        attachmentId: file.id,
        maxBytes,
      });
    let got = await download();
    for (const waitMs of [3_000, 8_000]) {
      if (got.ok && got.data) break;
      await new Promise((r) => setTimeout(r, waitMs));
      got = await download();
    }
    if (!got.ok || !got.data) continue;
    const mime = resolveMediaMimeFromName(file.name || "", listedMime || String(got.data.contentType || ""));
    if (!mime) continue;
    const kind = mediaKindForMime(mime);
    if (!kind) continue;
    const ext = storageExtForMime(mime, file.name || "") ?? (kind === "image" ? "jpg" : kind === "audio" ? "ogg" : "bin");
    const path = `${ownerId}/${randomUUID()}.${ext}`;
    const { error } = await supabaseAdmin.storage
      .from("community-posts")
      .upload(path, got.data.bytes, { contentType: mime, upsert: false });
    if (error) continue;
    const url = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "")}/storage/v1/object/public/community-posts/${path}`;
    if (kind === "file") {
      media.push({ url, kind, name: file.name || `document.${ext}` });
    } else if (kind === "audio") {
      // Transcribed now so it's ready to read and the AI drafts can use it.
      const transcript = await transcribeAudio(got.data.bytes);
      media.push(transcript ? { url, kind, transcript } : { url, kind });
    } else {
      media.push({ url, kind });
    }
  }
  return media;
}

const FILES_NOTE = "(Sent a photo or file on WhatsApp. Open WhatsApp to see it.)";

function bodyOf(msg: IncomingMessage, media: CommunityPostMediaItem[] = []): string {
  const allCopied = msg.hasFiles && media.length > 0 && media.length >= msg.files.length;
  if (allCopied) {
    return supportComposerFallbackBody({
      text: msg.text,
      voice: media.some((m) => m.kind === "audio"),
      video: media.some((m) => m.kind === "video"),
      imageCount: media.filter((m) => m.kind === "image").length,
      fileCount: media.filter((m) => m.kind === "file").length,
    });
  }
  if (!msg.text) return FILES_NOTE;
  return msg.hasFiles ? `${msg.text}\n\n${FILES_NOTE}` : msg.text;
}

const firstNames = new Map<string, string>();
async function firstNameOf(profileId: string): Promise<string> {
  const cached = firstNames.get(profileId);
  if (cached) return cached;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", profileId)
    .maybeSingle();
  const name = String(data?.full_name || "").trim().split(/\s+/)[0] || "BCA";
  firstNames.set(profileId, name);
  return name;
}

/** Which Support chat a new WhatsApp message between this phone and this coach belongs in. */
async function reportForMessage(input: {
  line: SupportWhatsAppLine;
  coachId: string;
}): Promise<string | null> {
  const { data: last } = await supabaseAdmin
    .from("support_whatsapp_chats")
    .select("last_report_id, last_sent_at, report:community_feedback_reports!last_report_id(whatsapp_admin_id)")
    .eq("line_id", input.line.id)
    .eq("coach_id", input.coachId)
    .maybeSingle();
  const lastReport = (Array.isArray(last?.report) ? last.report[0] : last?.report) as
    | { whatsapp_admin_id: string | null }
    | null
    | undefined;
  const othersChat = Boolean(
    lastReport?.whatsapp_admin_id && lastReport.whatsapp_admin_id !== input.line.admin_id
  );
  if (
    last?.last_report_id &&
    last.last_sent_at &&
    !othersChat &&
    Date.now() - Date.parse(String(last.last_sent_at)) < FOLLOW_LAST_SENT_MS
  ) {
    return last.last_report_id as string;
  }
  const { data: waReport } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", input.coachId)
    .eq("source", "whatsapp")
    .eq("whatsapp_admin_id", input.line.admin_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (waReport?.id as string | undefined) ?? null;
}

async function rememberChat(input: {
  line: SupportWhatsAppLine;
  coachId: string;
  chatId: string;
  reportId?: string | null;
  sentAt?: string | null;
}) {
  const patch: Record<string, unknown> = {
    line_id: input.line.id,
    coach_id: input.coachId,
    unipile_chat_id: input.chatId,
  };
  if (input.reportId) patch.last_report_id = input.reportId;
  if (input.sentAt) patch.last_sent_at = input.sentAt;
  await supabaseAdmin
    .from("support_whatsapp_chats")
    .upsert(patch, { onConflict: "line_id,coach_id" });
}

/**
 * Store one WhatsApp message in the coach's Support chat. Returns what
 * happened, for logs. Callers must have matched the chat to a coach first.
 */
async function ingestCoachMessage(input: {
  line: SupportWhatsAppLine;
  coachId: string;
  chatId: string;
  msg: IncomingMessage;
}): Promise<string> {
  const { line, coachId, chatId, msg } = input;

  const [{ data: seenReply }, { data: seenReport }] = await Promise.all([
    supabaseAdmin
      .from("community_feedback_replies")
      .select("id")
      .eq("whatsapp_message_id", msg.id)
      .maybeSingle(),
    supabaseAdmin
      .from("community_feedback_reports")
      .select("id")
      .eq("whatsapp_message_id", msg.id)
      .maybeSingle(),
  ]);
  if (seenReply?.id || seenReport?.id) return "duplicate";

  // BCA's own message sent from the app comes back as an echo: link it, don't copy it.
  if (msg.isSender) {
    const since = new Date(Date.parse(msg.createdAt) - 15 * 60 * 1000).toISOString();
    const { data: sentFromApp } = await supabaseAdmin
      .from("community_feedback_replies")
      .select("id, body, whatsapp_message_id, report:community_feedback_reports!inner(created_by)")
      .eq("via_whatsapp", true)
      .eq("report.created_by", coachId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5);
    // The "About your question" line isn't saved in the reply, so it's left out of the match.
    const sentText = sentTextOf(msg.text);
    // That line on its own, sent just ahead of a voice note.
    if (!sentText && !msg.hasFiles && sentFromApp?.length) return "echo_linked";
    const echo = (sentFromApp ?? []).find((r) => String(r.body || "").trim() === sentText);
    if (echo) {
      if (!echo.whatsapp_message_id) {
        await supabaseAdmin
          .from("community_feedback_replies")
          .update({ whatsapp_message_id: msg.id })
          .eq("id", echo.id);
      }
      return "echo_linked";
    }
    // A voice note or file sent from the app goes as its own message with no
    // text: it belongs to a reply that was just sent with files.
    if (!msg.text.trim() && msg.hasFiles) {
      const { data: withFiles } = await supabaseAdmin
        .from("community_feedback_replies")
        .select("id, report:community_feedback_reports!inner(created_by)")
        .eq("via_whatsapp", true)
        .eq("report.created_by", coachId)
        .not("media", "is", null)
        .gte("created_at", since)
        .limit(1);
      if (withFiles?.length) return "echo_linked";
    }
    // A New ticket's first message sent on WhatsApp, when Unipile gave no message id.
    const { data: openedFromApp } = await supabaseAdmin
      .from("community_feedback_reports")
      .select("id, details")
      .eq("created_by", coachId)
      .eq("source", "admin_created")
      .is("whatsapp_message_id", null)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5);
    const opening = (openedFromApp ?? []).find(
      (r) => String(r.details || "").trim() === msg.text.trim()
    );
    if (opening) {
      await supabaseAdmin
        .from("community_feedback_reports")
        .update({ whatsapp_message_id: msg.id })
        .eq("id", opening.id);
      return "echo_linked";
    }
  }

  const authorId = msg.isSender ? line.admin_id : coachId;
  const withName = await firstNameOf(line.admin_id);
  let reportId = await reportForMessage({ line, coachId });
  const media = msg.files.length ? await importWhatsAppFiles(line.unipile_account_id, msg, authorId) : [];
  // The same message to lots of coaches is an announcement: it mustn't change the chat's status.
  const maybeBlast = msg.isSender && couldBeBlast(msg.text);
  const undoIfBlast = async (id: string, statusBefore: string | null) => {
    if (!maybeBlast) return;
    await undoBlastStatus({ adminId: line.admin_id, reportId: id, text: bodyOf(msg, media), statusBefore }).catch(
      (err) => console.warn("support whatsapp blast:", err)
    );
  };

  if (!reportId) {
    const { data: created, error } = await supabaseAdmin
      .from("community_feedback_reports")
      .insert({
        created_by: coachId,
        created_by_admin: msg.isSender ? line.admin_id : null,
        source: "whatsapp",
        // A chat on an admin's own phone is theirs (Pam's phone goes to Pam).
        assigned_to: line.admin_id,
        type: "question",
        title: `WhatsApp with ${withName}`,
        whatsapp_admin_id: line.admin_id,
        details: bodyOf(msg, media),
        ...(media.length ? { media } : {}),
        status: msg.isSender ? "waiting_reply" : "open",
        whatsapp_message_id: msg.id,
        coach_last_read_at: msg.createdAt,
        created_at: msg.createdAt,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return "duplicate";
      throw new Error(error.message);
    }
    reportId = created.id as string;
    await rememberChat({ line, coachId, chatId });
    await undoIfBlast(reportId, null);
    return "chat_started";
  }

  const { data: before } = maybeBlast
    ? await supabaseAdmin.from("community_feedback_reports").select("status").eq("id", reportId).maybeSingle()
    : { data: null };
  const { error } = await supabaseAdmin.from("community_feedback_replies").insert({
    report_id: reportId,
    created_by: authorId,
    body: bodyOf(msg, media),
    ...(media.length ? { media } : {}),
    via_whatsapp: true,
    whatsapp_message_id: msg.id,
    whatsapp_with: withName,
    created_at: msg.createdAt,
  });
  if (error) {
    if (error.code === "23505") return "duplicate";
    throw new Error(error.message);
  }
  // The coach has seen this on WhatsApp already: no unread badge in the app.
  const { data: readRow } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("coach_last_read_at")
    .eq("id", reportId)
    .maybeSingle();
  const readAt = String(readRow?.coach_last_read_at || "");
  if (!readAt || Date.parse(readAt) < Date.parse(msg.createdAt)) {
    await supabaseAdmin
      .from("community_feedback_reports")
      .update({ coach_last_read_at: msg.createdAt })
      .eq("id", reportId);
  }
  await rememberChat({ line, coachId, chatId });
  if (before?.status) await undoIfBlast(reportId, before.status as string);
  return "reply_added";
}

/**
 * Catch-up: WhatsApp messages stored before files were copied in still say
 * "Open WhatsApp to see it". Fetch their files now and attach them.
 */
export async function backfillSupportWhatsAppFiles(
  opts: { sinceIso?: string; limit?: number } = {}
): Promise<{ checked: number; fixed: number }> {
  let checked = 0;
  let fixed = 0;
  for (const table of ["community_feedback_replies", "community_feedback_reports"] as const) {
    const textCol = table === "community_feedback_replies" ? "body" : "details";
    const ownerCol = "created_by";
    let query = supabaseAdmin
      .from(table)
      .select(`id, ${textCol}, ${ownerCol}, whatsapp_message_id`)
      .like(textCol, `%${FILES_NOTE}%`)
      .not("whatsapp_message_id", "is", null)
      .is("media", null);
    if (opts.sinceIso) query = query.gte("created_at", opts.sinceIso);
    const { data: rows } = await query
      .order("created_at", { ascending: false })
      .limit(opts.limit ?? 200);
    for (const row of (rows ?? []) as unknown as Array<Record<string, unknown>>) {
      checked += 1;
      const ref = await supportWhatsAppMessageRef(String(row.whatsapp_message_id));
      const got = await getUnipileMessage(ref);
      if (!got.ok || !got.data) continue;
      const msg = messageFromUnipile(got.data);
      if (!msg?.files.length) continue;
      const media = await importWhatsAppFiles(ref.account_id, msg, String(row[ownerCol]));
      if (!media.length) continue;
      await supabaseAdmin
        .from(table)
        .update({ [textCol]: bodyOf(msg, media), media })
        .eq("id", String(row.id));
      fixed += 1;
    }
  }
  return { checked, fixed };
}

/** Which phone and chat a saved WhatsApp message is in. */
export async function supportWhatsAppMessageRef(messageId: string): Promise<UnipileMessageRef> {
  const { data: reply } = await supabaseAdmin
    .from("community_feedback_replies")
    .select("report_id")
    .eq("whatsapp_message_id", messageId)
    .limit(1)
    .maybeSingle();
  const reports = supabaseAdmin
    .from("community_feedback_reports")
    .select("created_by, whatsapp_admin_id");
  const { data: report } = await (
    reply?.report_id ? reports.eq("id", reply.report_id) : reports.eq("whatsapp_message_id", messageId)
  )
    .limit(1)
    .maybeSingle();
  const line = report?.whatsapp_admin_id
    ? await supportWhatsAppLineForAdmin(String(report.whatsapp_admin_id))
    : null;
  const { data: chat } = line
    ? await supabaseAdmin
        .from("support_whatsapp_chats")
        .select("unipile_chat_id")
        .eq("line_id", line.id)
        .eq("coach_id", report?.created_by)
        .limit(1)
        .maybeSingle()
    : { data: null };
  return {
    account_id: line?.unipile_account_id ?? "",
    chat_id: String(chat?.unipile_chat_id ?? ""),
    message_id: messageId,
  };
}

/** Webhook: one message on a linked BCA WhatsApp. */
export async function handleSupportWhatsAppWebhook(
  line: SupportWhatsAppLine,
  body: Record<string, unknown>
): Promise<string> {
  const chatId = String(body.chat_id || "").trim();
  if (!chatId) return "missing_chat";

  // A reaction sent as a message event: it goes on the message it's on.
  const flags = parseUnipileMessageFlags({ ...body, text: body.message || body.text });
  if (isUnipileReactionEvent(flags) && flags.parentId) {
    return handleSupportWhatsAppReactionWebhook(line, body);
  }

  const { data: known } = await supabaseAdmin
    .from("support_whatsapp_chats")
    .select("coach_id")
    .eq("line_id", line.id)
    .eq("unipile_chat_id", chatId)
    .maybeSingle();
  let coachId = (known?.coach_id as string | undefined) ?? null;
  if (!coachId) {
    const chat = await getUnipileChat(line.unipile_account_id, chatId);
    if (!chat.ok || !chat.data) return "chat_lookup_failed";
    coachId = coachIdForChat(chat.data, await loadCoachPhoneIndex());
  }
  if (!coachId) return "not_a_coach"; // personal chat: nothing stored

  const msg = messageFromUnipile({
    ...body,
    id: body.message_id || body.id,
    text: body.message || body.text,
  });
  if (!msg) return "skipped";
  return ingestCoachMessage({ line, coachId, chatId, msg });
}

/**
 * Poll a line for coach chats active since `sinceIso` (localhost has no
 * webhooks; the first run after linking brings in recent history).
 */
export async function syncSupportWhatsAppLine(
  line: SupportWhatsAppLine,
  opts: { sinceIso: string; deadlineAt?: number }
): Promise<{ chats: number; messages: number }> {
  const index = await loadCoachPhoneIndex();
  const firstImport = !line.last_synced_at;
  const startedAt = new Date().toISOString();
  let cursor: string | null = null;
  let chats = 0;
  let messages = 0;
  const touchedReports = new Set<string>();
  // Out of time or a failed page: leave last_synced_at alone so the next pass picks up the rest.
  let unfinished = false;
  const outOfTime = () => Boolean(opts.deadlineAt && Date.now() > opts.deadlineAt);

  for (let page = 0; page < 10 && !unfinished; page += 1) {
    const listed = await listUnipileChats({
      account_id: line.unipile_account_id,
      limit: 100,
      cursor,
      after: opts.sinceIso,
    });
    if (!listed.ok) {
      unfinished = true;
      break;
    }
    for (const chat of listed.data?.items ?? []) {
      if (outOfTime()) {
        unfinished = true;
        break;
      }
      const coachId = coachIdForChat(chat, index);
      if (!coachId) continue; // personal chat: never read its messages
      const chatId = String(chat.id || "").trim();
      if (!chatId) continue;
      chats += 1;
      const pulled = await listUnipileChatMessages({
        account_id: line.unipile_account_id,
        chat_id: chatId,
        limit: 50,
      });
      if (!pulled.ok) continue;
      // Reactions ride on the message they're on, which may be older than sinceIso.
      for (const raw of pulled.data?.items ?? []) {
        const id = String(raw.id || raw.message_id || "").trim();
        const reactions = parseUnipileMessageFlags(raw).reactions;
        if (!id || !reactions.length) continue;
        for (const r of reactions) {
          await applySupportWhatsAppReaction({ line, messageId: id, reaction: r.value, fromBca: Boolean(r.is_sender), keepIfGone: true });
        }
      }
      const items = (pulled.data?.items ?? [])
        .map((m) => messageFromUnipile(m))
        .filter((m): m is IncomingMessage => Boolean(m))
        .filter((m) => m.createdAt >= opts.sinceIso)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      // One look-up per chat for what's already in, so a resumed import moves on quickly.
      const { data: seenRows } = items.length
        ? await supabaseAdmin
            .from("community_feedback_replies")
            .select("whatsapp_message_id")
            .in("whatsapp_message_id", items.map((m) => m.id))
        : { data: [] };
      const seen = new Set((seenRows ?? []).map((row) => row.whatsapp_message_id as string));
      for (const msg of items) {
        if (seen.has(msg.id)) continue;
        if (outOfTime()) {
          unfinished = true;
          break;
        }
        const result = await ingestCoachMessage({ line, coachId, chatId, msg });
        if (result === "reply_added" || result === "chat_started") messages += 1;
      }
      if (firstImport && items.length) {
        const reportId = await reportForMessage({ line, coachId });
        if (reportId) touchedReports.add(reportId);
      }
    }
    cursor = listed.data?.cursor ?? null;
    if (!cursor) break;
  }

  if (unfinished) return { chats, messages };

  // History, not new work: chats gone quiet for 3+ days start as Done.
  for (const reportId of touchedReports) {
    const { data: latest } = await supabaseAdmin
      .from("community_feedback_replies")
      .select("created_at")
      .eq("report_id", reportId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: report } = await supabaseAdmin
      .from("community_feedback_reports")
      .select("created_at")
      .eq("id", reportId)
      .maybeSingle();
    const lastAt = String(latest?.created_at || report?.created_at || "");
    if (lastAt && Date.now() - Date.parse(lastAt) > IMPORT_QUIET_MS) {
      await supabaseAdmin
        .from("community_feedback_reports")
        .update({ status: "resolved" })
        .eq("id", reportId)
        .eq("source", "whatsapp");
    }
  }

  await supabaseAdmin
    .from("support_whatsapp_lines")
    .update({ last_synced_at: startedAt })
    .eq("id", line.id);
  return { chats, messages };
}

// ---------------------------------------------------------------------------
// Reactions (19 Nov): "got it" without another message
// ---------------------------------------------------------------------------

/**
 * A reaction on WhatsApp to a message in a coach's Support chat. In a
 * one-to-one chat the reaction is the other side's: on the coach's message
 * it's BCA (this line's admin), on BCA's it's the coach. It counts as the
 * old "Seen" tick, so the chat stops waiting. An empty reaction takes it off.
 * `fromBca` (when known) skips someone reacting to their own message.
 */
export async function applySupportWhatsAppReaction(input: {
  line: SupportWhatsAppLine;
  messageId: string;
  reaction: string;
  fromBca?: boolean | null;
  /** Polling only sees reactions that are there: never take one off. */
  keepIfGone?: boolean;
}): Promise<string> {
  const emoji = input.reaction.trim().slice(0, 16);
  if (!emoji && input.keepIfGone) return "skipped";

  const { data: reply } = await supabaseAdmin
    .from("community_feedback_replies")
    .select("id, report_id, created_at, created_by, as_ava, seen_at, seen_reaction, report:community_feedback_reports!inner(created_by)")
    .eq("whatsapp_message_id", input.messageId)
    .maybeSingle();
  if (reply) {
    const report = (Array.isArray(reply.report) ? reply.report[0] : reply.report) as { created_by: string } | null;
    const coachId = report?.created_by ?? null;
    if (!coachId) return "no_coach";
    const coachWrote = reply.created_by === coachId && !reply.as_ava;
    if (input.fromBca != null && input.fromBca === !coachWrote) {
      return bcaTickOnOwnMessage({ ...input, emoji, reportId: reply.report_id, messageAt: reply.created_at });
    }
    if (!emoji && !reply.seen_at) return "unchanged";
    if (emoji && reply.seen_at && reply.seen_reaction === emoji) return "unchanged";
    await supabaseAdmin
      .from("community_feedback_replies")
      .update(
        emoji
          ? { seen_at: new Date().toISOString(), seen_by: coachWrote ? input.line.admin_id : coachId, seen_reaction: emoji }
          : { seen_at: null, seen_by: null, seen_reaction: null }
      )
      .eq("id", reply.id);
    // The coach reacted to BCA's message, so they've read it: not unread in the app.
    if (emoji && !coachWrote) {
      await markCoachReadFromWhatsApp({ reportId: reply.report_id, coachId, seenAt: reply.created_at });
    }
    if (coachWrote) {
      const ticked = await doneFromBcaTick({
        reportId: reply.report_id,
        messageAt: reply.created_at,
        emoji,
        before: reply.seen_reaction as string | null,
        coachWrote,
      });
      if (ticked) return ticked;
    }
    return emoji ? "reaction_added" : "reaction_removed";
  }

  const { data: report } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id, created_at, created_by, created_by_admin, source, opening_seen_at, opening_seen_reaction")
    .eq("whatsapp_message_id", input.messageId)
    .maybeSingle();
  if (!report?.created_by) return "not_ours";
  const coachWrote = !supportChatOpenedByBca(report);
  if (input.fromBca != null && input.fromBca === !coachWrote) {
    return bcaTickOnOwnMessage({ ...input, emoji, reportId: report.id, messageAt: report.created_at });
  }
  if (!emoji && !report.opening_seen_at) return "unchanged";
  if (emoji && report.opening_seen_at && report.opening_seen_reaction === emoji) return "unchanged";
  await supabaseAdmin
    .from("community_feedback_reports")
    .update(
      emoji
        ? {
            opening_seen_at: new Date().toISOString(),
            opening_seen_by: coachWrote ? input.line.admin_id : report.created_by,
            opening_seen_reaction: emoji,
          }
        : { opening_seen_at: null, opening_seen_by: null, opening_seen_reaction: null }
    )
    .eq("id", report.id);
  if (coachWrote) {
    const ticked = await doneFromBcaTick({
      reportId: report.id,
      messageAt: report.created_at,
      emoji,
      before: report.opening_seen_reaction as string | null,
      coachWrote,
    });
    if (ticked) return ticked;
  }
  return emoji ? "reaction_added" : "reaction_removed";
}

/**
 * BCA's ✅ on the coach's message (9 Dec): Done if it's the chat's last
 * message. Swapping the ✅ for another reaction, or taking it off, opens it again.
 */
async function doneFromBcaTick(input: {
  reportId: string;
  messageAt: string;
  emoji: string;
  before: string | null;
  coachWrote: boolean;
}): Promise<string | null> {
  if (isDoneReaction(input.emoji)) {
    return (await setDoneFromTick({ ...input, done: true })) ? "done_by_tick" : null;
  }
  if (isDoneReaction(input.before)) {
    return (await setDoneFromTick({ ...input, done: false })) ? "reopened_by_untick" : null;
  }
  return null;
}

/**
 * BCA reacting to its own message: only a ✅ on the last message (Done) or
 * taking a reaction off (open again) counts. Webhooks only: polling sees the
 * same ✅ on every pass and would close a chat BCA has since opened again.
 */
async function bcaTickOnOwnMessage(input: {
  emoji: string;
  fromBca?: boolean | null;
  keepIfGone?: boolean;
  reportId: string;
  messageAt: string;
}): Promise<string> {
  if (!input.fromBca || input.keepIfGone) return "own_message";
  if (input.emoji && !isDoneReaction(input.emoji)) return "own_message";
  const done = Boolean(input.emoji);
  const changed = await setDoneFromTick({ ...input, coachWrote: false, done });
  if (!changed) return "own_message";
  return done ? "done_by_tick" : "reopened_by_untick";
}

/**
 * Close or reopen the chat from a ✅, only if the ticked message is still its
 * last. On an older message the tick is only "seen", so a newer question can't
 * be closed by accident. A new coach message reopens a Done chat anyway (trigger).
 */
async function setDoneFromTick(input: {
  reportId: string;
  messageAt: string;
  coachWrote: boolean;
  done: boolean;
}): Promise<boolean> {
  // Only a newer message from the coach blocks it: BCA's own later messages
  // (group broadcasts, replies) don't leave a question open (Todd, 11 Dec).
  const { data: chat } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("created_by")
    .eq("id", input.reportId)
    .maybeSingle();
  if (!chat?.created_by) return false;
  const { data: newer } = await supabaseAdmin
    .from("community_feedback_replies")
    .select("id")
    .eq("report_id", input.reportId)
    .eq("created_by", chat.created_by)
    .gt("created_at", input.messageAt)
    .limit(1);
  if (newer?.length) return false;
  const update = supabaseAdmin
    .from("community_feedback_reports")
    .update({ status: input.done ? "resolved" : input.coachWrote ? "open" : "waiting_reply" })
    .eq("id", input.reportId);
  const { data, error } = await (input.done ? update.neq("status", "resolved") : update.eq("status", "resolved")).select("id");
  if (error) throw new Error(error.message);
  return Boolean(data?.length);
}

/**
 * The coach read or reacted on WhatsApp to BCA's reply sent at `seenAt`: count
 * it, and BCA's replies before it, as read in the app too (no unread badge),
 * even on a Done ticket. A reply that never went on WhatsApp stays unread.
 */
export async function markCoachReadFromWhatsApp(input: {
  reportId: string;
  coachId: string;
  seenAt: string;
}): Promise<void> {
  const [{ data: report }, { data: replies }] = await Promise.all([
    supabaseAdmin
      .from("community_feedback_reports")
      .select("coach_last_read_at")
      .eq("id", input.reportId)
      .maybeSingle(),
    supabaseAdmin
      .from("community_feedback_replies")
      .select("created_by, created_at, whatsapp_message_id")
      .eq("report_id", input.reportId)
      .lte("created_at", input.seenAt),
  ]);
  const readTo = coachLastReadAfterWhatsAppSeen({
    lastRead: (report?.coach_last_read_at as string | null) ?? null,
    seenAt: input.seenAt,
    replies: replies ?? [],
    coachId: input.coachId,
  });
  if (!readTo) return;
  await supabaseAdmin
    .from("community_feedback_reports")
    .update({ coach_last_read_at: readTo })
    .eq("id", input.reportId);
}

/** Webhook: someone reacted on a linked BCA WhatsApp. Only coach chats' messages are ours. */
export async function handleSupportWhatsAppReactionWebhook(
  line: SupportWhatsAppLine,
  body: Record<string, unknown>
): Promise<string> {
  const flags = parseUnipileMessageFlags(body);
  // A dedicated reaction webhook names the message reacted to in message_id;
  // a reaction sent as a message event names it as its parent.
  const dedicated = String(body.event || "").toLowerCase().includes("reaction") || "reaction" in body;
  const messageId = flags.parentId || (dedicated ? String(body.message_id || "").trim() : "");
  if (!messageId) return "reaction_no_message";
  const reaction = dedicated ? String(body.reaction ?? "") : extractReactionEmoji(flags.text);
  let fromBca = reactionFromBca(body, line.phone);
  // WhatsApp hid the phone number (@lid): Unipile's copy of the message says whose it is.
  if (fromBca == null) {
    const held = await getUnipileMessage({
      account_id: line.unipile_account_id,
      chat_id: String(body.chat_id || "").trim(),
      message_id: messageId,
    });
    if (held.ok && held.data) fromBca = reactionFromBcaOnMessage(body, reaction, held.data);
  }
  return applySupportWhatsAppReaction({ line, messageId, reaction, fromBca });
}

/** BCA reacted in the app to a coach's WhatsApp message: send it on WhatsApp too ("" takes it off). */
export async function reactOnSupportWhatsApp(input: {
  whatsappMessageId: string;
  reaction: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const sent = await reactUnipileMessage({
    ...(await supportWhatsAppMessageRef(input.whatsappMessageId)),
    reaction: input.reaction ?? "",
  });
  if (!sent.ok) return { ok: false, error: sent.error || "WhatsApp did not take the reaction." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sending from the app
// ---------------------------------------------------------------------------

export type SupportWhatsAppRoute =
  | { ok: true; line: SupportWhatsAppLine; fromName: string; to: string; coachId: string }
  | { ok: false; reason: string };

/** Which phone a WhatsApp reply on this ticket would go from, and to. */
export async function supportWhatsAppRoute(input: {
  reportId: string;
  adminId: string;
}): Promise<SupportWhatsAppRoute> {
  const { data: report } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("created_by, whatsapp_admin_id")
    .eq("id", input.reportId)
    .maybeSingle();
  const coachId = (report?.created_by as string | null) ?? null;
  if (!coachId) return { ok: false, reason: "This chat has no coach." };
  const route = await supportWhatsAppRouteForCoach({ coachId, adminId: input.adminId });
  // A WhatsApp chat only goes out from the phone it's on.
  const ownerId = (report?.whatsapp_admin_id as string | null) ?? null;
  if (!ownerId || !route.ok) return route;
  const owner = await firstNameOf(ownerId);
  if (input.adminId !== ownerId) {
    return { ok: false, reason: `This chat is on ${owner}'s phone. Send as ${owner} to reply on WhatsApp.` };
  }
  if (route.line.admin_id !== ownerId) return { ok: false, reason: `${owner}'s WhatsApp needs relinking.` };
  return route;
}

/** Which phone a WhatsApp message to this coach would go from (New ticket, before the ticket exists). */
export async function supportWhatsAppRouteForCoach(input: {
  coachId: string;
  adminId: string;
}): Promise<SupportWhatsAppRoute> {
  const { coachId } = input;
  const { data: coach } = await supabaseAdmin
    .from("profiles")
    .select("phone, role")
    .eq("id", coachId)
    .maybeSingle();
  const to = phoneMatchKey((coach?.phone as string | null) ?? null);
  if (!to) return { ok: false, reason: "No phone number on this coach's profile." };

  const lines = (await listSupportWhatsAppLines()).filter((l) => l.status === "OK");
  if (!lines.length) return { ok: false, reason: "Link your WhatsApp first (Support → Inbox)." };
  if (lines.some((l) => l.phone === to)) {
    return { ok: false, reason: "That number is one of BCA's own." };
  }
  // Your own phone first; else the phone this coach last talked to.
  let line = lines.find((l) => l.admin_id === input.adminId) ?? null;
  if (!line) {
    const { data: chats } = await supabaseAdmin
      .from("support_whatsapp_chats")
      .select("line_id, last_sent_at, created_at")
      .eq("coach_id", coachId)
      .order("last_sent_at", { ascending: false, nullsFirst: false });
    const lineId = chats?.find((c) => lines.some((l) => l.id === c.line_id))?.line_id;
    line = lines.find((l) => l.id === lineId) ?? lines[0]!;
  }
  return { ok: true, line, fromName: await firstNameOf(line.admin_id), to, coachId };
}

type WhatsAppFile = { blob: Blob; filename: string };

/**
 * All the reply's files: its voice note (if any) kept apart so it can go as a
 * real voice note, and any video put first so it leads the pictures.
 */
async function filesForMedia(
  media: unknown
): Promise<{ files: WhatsAppFile[]; voice: WhatsAppFile | null }> {
  const items = Array.isArray(media)
    ? [...media]
        .slice(0, SUPPORT_REPLY_MEDIA_MAX)
        .sort((a, b) => Number(b?.kind === "video") - Number(a?.kind === "video"))
    : [];
  const files: WhatsAppFile[] = [];
  let voice: WhatsAppFile | null = null;
  for (const item of items) {
    const url = typeof item?.url === "string" ? item.url : "";
    if (!url) continue;
    const res = await fetch(url).catch(() => null);
    if (!res?.ok) continue;
    const blob = await res.blob();
    const fromUrl = decodeURIComponent(url.split("?")[0]!.split("/").pop() || "file");
    const file = { blob, filename: (typeof item.name === "string" && item.name) || fromUrl };
    if (item.kind === "audio" && !voice) voice = file;
    else files.push(file);
  }
  // WhatsApp plays voice notes only as a standard .m4a; Chrome's recording
  // arrives "no longer available", so every voice note is re-saved first.
  if (voice) {
    const m4a = await voiceNoteAsM4a(voice);
    if (m4a) voice = m4a;
  }
  return { files, voice };
}

/** True when a reply has a voice note among its files. */
function hasVoiceNote(media: unknown): boolean {
  return Array.isArray(media) && media.some((item) => item?.kind === "audio");
}

/** Matches the line supportWhatsAppLeadLine writes. */
const LEAD_LINE = /^\*About (?:your email|our message in the app|your question in the app)(?:: [^\n]*)?\*(?=\n|$)/;
/** A Blueprint chat message on WhatsApp: "*About … in your Blueprint*", the message, "See it in the app: link". */
const APP_LINK_LINE = /\n*See it in the app: \S+\s*$/;
const BLUEPRINT_LEAD_LINE = /^\*About [^\n]*\*(?=\n|$)/;

/** What BCA typed in the app, without the lines added on the way to WhatsApp. */
export function sentTextOf(text: string): string {
  const trimmed = text.trim();
  if (APP_LINK_LINE.test(trimmed)) {
    return trimmed.replace(APP_LINK_LINE, "").trim().replace(BLUEPRINT_LEAD_LINE, "").trim();
  }
  return trimmed.replace(LEAD_LINE, "").trim();
}

/**
 * The first WhatsApp message on a chat that began in the app or by email
 * starts with a bold line saying what it's about, so it doesn't land out of
 * the blue. Null once the chat is already on WhatsApp. Not saved in the reply.
 */
export async function supportWhatsAppLeadLine(
  reportId: string,
  exceptReplyId?: string
): Promise<string | null> {
  const { data: report } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("source, title, whatsapp_message_id")
    .eq("id", reportId)
    .maybeSingle();
  if (!report || report.source === "whatsapp" || report.whatsapp_message_id) return null;

  let earlier = supabaseAdmin
    .from("community_feedback_replies")
    .select("id")
    .eq("report_id", reportId)
    .eq("via_whatsapp", true)
    .limit(1);
  if (exceptReplyId) earlier = earlier.neq("id", exceptReplyId);
  const { data: onWhatsApp } = await earlier;
  if (onWhatsApp?.length) return null;

  const about =
    report.source === "email_inbox"
      ? "About your email"
      : report.source === "admin_created"
        ? "About our message in the app"
        : "About your question in the app";
  const title = String(report.title || "").trim();
  return `*${title ? `${about}: ${title}` : about}*`;
}

/** Send a saved Support reply to the coach on WhatsApp and mark it. */
export async function sendSupportReplyOnWhatsApp(input: {
  replyId: string;
  adminId: string;
}): Promise<{ ok: true; fromName: string } | { ok: false; error: string }> {
  const { data: reply } = await supabaseAdmin
    .from("community_feedback_replies")
    .select("id, report_id, created_by, body, media, via_whatsapp")
    .eq("id", input.replyId)
    .maybeSingle();
  if (!reply) return { ok: false, error: "Reply not found." };
  if (reply.via_whatsapp) return { ok: true, fromName: "" };

  // "Send as" Pam goes from Pam's phone when she has linked one.
  const route = await supportWhatsAppRoute({
    reportId: reply.report_id as string,
    adminId: (reply.created_by as string | null) || input.adminId,
  });
  if (!route.ok) return { ok: false, error: route.reason };

  let body = String(reply.body || "").trim();
  // "Sent a voice note" is only the app's label: on WhatsApp the voice note speaks for itself.
  if (hasVoiceNote(reply.media) && body === supportComposerFallbackBody({ text: "", voice: true })) {
    body = "";
  }
  const lead = await supportWhatsAppLeadLine(reply.report_id as string, reply.id as string);
  // Marked before it goes: WhatsApp echoes each message back within a second,
  // and an echo of an unmarked reply is saved as a second copy.
  await supabaseAdmin
    .from("community_feedback_replies")
    .update({ via_whatsapp: true, whatsapp_with: route.fromName })
    .eq("id", reply.id);
  const sent = await sendOnWhatsApp(route, body, reply.media, lead).catch((err) => ({
    ok: false as const,
    error: err instanceof Error ? err.message : "WhatsApp did not send.",
  }));
  if (!sent.ok) {
    await supabaseAdmin
      .from("community_feedback_replies")
      .update({ via_whatsapp: false, whatsapp_with: null })
      .eq("id", reply.id);
    return sent;
  }

  await supabaseAdmin
    .from("community_feedback_replies")
    .update({
      via_whatsapp: true,
      whatsapp_with: route.fromName,
      ...(sent.messageId ? { whatsapp_message_id: sent.messageId } : {}),
    })
    .eq("id", reply.id);
  await rememberChat({
    line: route.line,
    coachId: route.coachId,
    chatId: sent.chatId,
    reportId: reply.report_id as string,
    sentAt: new Date().toISOString(),
  });
  return { ok: true, fromName: route.fromName };
}

/** Placeholder text a ticket gets when it was only attachments: not worth sending. */
const OPENING_PLACEHOLDERS = new Set(["(See attachments.)", "See voice note attached."]);

/**
 * Send a ticket's first message (New ticket in admin Support) to the coach on
 * WhatsApp, from the phone of whoever it's from. The coach's answer then lands
 * in this ticket.
 */
export async function sendSupportOpeningOnWhatsApp(input: {
  reportId: string;
  adminId: string;
}): Promise<{ ok: true; fromName: string } | { ok: false; error: string }> {
  const { data: report } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id, created_by_admin, details, media, whatsapp_message_id")
    .eq("id", input.reportId)
    .maybeSingle();
  if (!report) return { ok: false, error: "Ticket not found." };
  if (report.whatsapp_message_id) return { ok: true, fromName: "" };

  const route = await supportWhatsAppRoute({
    reportId: report.id as string,
    adminId: (report.created_by_admin as string | null) || input.adminId,
  });
  if (!route.ok) return { ok: false, error: route.reason };

  const details = String(report.details || "").trim();
  const text = OPENING_PLACEHOLDERS.has(details) ? "" : details;
  const sent = await sendOnWhatsApp(route, text, report.media);
  if (!sent.ok) return sent;

  if (sent.messageId) {
    // Also how the echo from the phone is recognised and not saved twice.
    await supabaseAdmin
      .from("community_feedback_reports")
      .update({ whatsapp_message_id: sent.messageId })
      .eq("id", report.id);
  }
  await rememberChat({
    line: route.line,
    coachId: route.coachId,
    chatId: sent.chatId,
    reportId: report.id as string,
    sentAt: new Date().toISOString(),
  });
  return { ok: true, fromName: route.fromName };
}

/**
 * Send a message that isn't a Support reply (a Blueprint page chat message, 9 Dec)
 * to the coach on WhatsApp, from the sender's phone. Their answer lands in
 * their WhatsApp chat in Support, as any WhatsApp from them does.
 */
export async function sendCoachMessageOnWhatsApp(input: {
  coachId: string;
  adminId: string;
  text: string;
  media?: unknown;
  /** The Support chat the coach's answer on WhatsApp should land in (their Blueprint chat). */
  reportId?: string | null;
}): Promise<{ ok: true; fromName: string } | { ok: false; error: string }> {
  const route = await supportWhatsAppRouteForCoach({ coachId: input.coachId, adminId: input.adminId });
  if (!route.ok) return { ok: false, error: route.reason };
  const sent = await sendOnWhatsApp(route, input.text, input.media ?? null);
  if (!sent.ok) return sent;
  await rememberChat({
    line: route.line,
    coachId: route.coachId,
    chatId: sent.chatId,
    ...(input.reportId ? { reportId: input.reportId, sentAt: new Date().toISOString() } : {}),
  });
  return { ok: true, fromName: route.fromName };
}

/**
 * Send an internal note from one BCA person's phone to another's. It only goes
 * out: BCA's own numbers are never matched to a coach, so nothing in that
 * private chat is read or saved.
 */
export async function sendStaffMessageOnWhatsApp(input: {
  fromAdminId: string;
  toAdminId: string;
  text: string;
  media?: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const lines = await listSupportWhatsAppLines();
  const from = lines.find((l) => l.admin_id === input.fromAdminId && l.status === "OK");
  if (!from) return { ok: false, error: "link your WhatsApp first (Support → Settings)." };
  const to = lines.find((l) => l.admin_id === input.toAdminId)?.phone;
  if (!to) return { ok: false, error: "their WhatsApp isn't linked to Support." };

  const { voice } = await filesForMedia(input.media);
  const started = await startUnipileChat({
    account_id: from.unipile_account_id,
    attendees_ids: [`${to}@s.whatsapp.net`],
    text: input.text,
  });
  if (!started.ok || !started.data?.chat_id) {
    return { ok: false, error: started.error || "try again." };
  }
  if (hasVoiceNote(input.media)) {
    const sent = voice
      ? await sendUnipileChatMessage({
          chat_id: started.data.chat_id,
          account_id: from.unipile_account_id,
          voice_message: voice,
        })
      : null;
    if (!sent?.ok) return { ok: false, error: "the text went, but the voice note didn't." };
  }
  return { ok: true };
}

/**
 * Send text and files to the coach on WhatsApp: their existing chat, or a new one.
 * `lead` (what the chat is about) always comes first: on its own ahead of a
 * voice note, otherwise at the top of the text.
 */
async function sendOnWhatsApp(
  route: Extract<SupportWhatsAppRoute, { ok: true }>,
  body: string,
  media: unknown,
  lead: string | null = null
): Promise<{ ok: true; chatId: string; messageId: string | null } | { ok: false; error: string }> {
  const { line, coachId, to } = route;
  const { files: attachments, voice } = await filesForMedia(media);
  const leadAlone = voice ? lead : null;
  const text = lead && !leadAlone ? (body ? `${lead}\n\n${body}` : lead) : body;

  const { data: chatRow } = await supabaseAdmin
    .from("support_whatsapp_chats")
    .select("unipile_chat_id")
    .eq("line_id", line.id)
    .eq("coach_id", coachId)
    .maybeSingle();

  // The voice note goes on its own, as a real WhatsApp voice note (play button,
  // not a file), and first, so the coach hears it before the text and pictures.
  // If WhatsApp won't take the format, it goes as a file instead.
  const sendVoice = async (toChat: string) => {
    if (!voice) return null;
    let sent = await sendUnipileChatMessage({
      chat_id: toChat,
      account_id: line.unipile_account_id,
      voice_message: voice,
    }).catch(() => null);
    if (!sent?.ok) {
      sent = await sendUnipileChatMessage({
        chat_id: toChat,
        account_id: line.unipile_account_id,
        attachments: [voice],
      }).catch(() => null);
    }
    return sent;
  };

  let chatId = (chatRow?.unipile_chat_id as string | undefined) ?? null;
  let messageId: string | null = null;
  let voiceSent: Awaited<ReturnType<typeof sendVoice>> = null;
  if (chatId) {
    if (leadAlone) {
      const sent = await sendUnipileChatMessage({
        chat_id: chatId,
        account_id: line.unipile_account_id,
        text: leadAlone,
      });
      if (!sent.ok) return { ok: false, error: sent.error || "WhatsApp did not send." };
    }
    voiceSent = await sendVoice(chatId);
    if (text || attachments.length) {
      const sent = await sendUnipileChatMessage({
        chat_id: chatId,
        account_id: line.unipile_account_id,
        text,
        attachments: attachments.length ? attachments : undefined,
      });
      if (!sent.ok) return { ok: false, error: sent.error || "WhatsApp did not send." };
      messageId = sent.data?.message_id ?? null;
    }
  } else {
    const started = await startUnipileChat({
      account_id: line.unipile_account_id,
      attendees_ids: [`${to}@s.whatsapp.net`],
      text: leadAlone ?? text,
    });
    if (!started.ok || !started.data?.chat_id) {
      return { ok: false, error: started.error || "WhatsApp did not send." };
    }
    chatId = started.data.chat_id;
    if (!leadAlone) messageId = started.data.message_id ?? null;
    // A brand-new chat has to open with text, so here the voice note comes straight after it.
    voiceSent = await sendVoice(chatId);
    const textAfter = leadAlone ? text : "";
    if (textAfter || attachments.length) {
      const sent = await sendUnipileChatMessage({
        chat_id: chatId,
        account_id: line.unipile_account_id,
        text: textAfter || undefined,
        attachments: attachments.length ? attachments : undefined,
      }).catch(() => null);
      if (textAfter && !sent?.ok) {
        return { ok: false, error: sent?.error || "WhatsApp did not send." };
      }
      messageId = messageId ?? sent?.data?.message_id ?? null;
    }
  }

  if (voice && !voiceSent?.ok && !messageId) {
    return { ok: false, error: voiceSent?.error || "WhatsApp did not send the voice note." };
  }
  messageId = messageId ?? voiceSent?.data?.message_id ?? null;
  return { ok: true, chatId, messageId };
}
