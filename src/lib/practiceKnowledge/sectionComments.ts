import { parseStoredCommunityPostMedia, type CommunityPostMediaItem } from "@/lib/communityPostMedia";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { adminReadCursor, BLUEPRINT_CHAT_HINT, BLUEPRINT_CHAT_TITLE, BLUEPRINT_CHAT_TOPIC, replySide } from "./blueprintChat";
import type {
  CommentAuthorSide,
  CommentPerson,
  CommentReaderSide,
  CommentReads,
  SectionComment,
} from "./sectionCommentTypes";

/**
 * The Blueprint page chats. Since 15 Dec (job 430) they are one Support chat
 * per coach (see blueprintChat.ts): each message is a reply on it with its
 * page chat key. practice_section_comments holds the messages from before; a
 * coach's are copied into their Support chat when it is made, and read from
 * there until then. Read marks stay per page in practice_section_comment_reads.
 */

type CommentRow = {
  id: string;
  coach_id: string;
  section_key: string;
  author_id: string | null;
  author_side: CommentAuthorSide;
  assignee_id: string | null;
  body: string;
  media: unknown;
  created_at: string;
  updated_at: string | null;
  via_email?: boolean | null;
  via_whatsapp?: boolean | null;
  whatsapp_with?: string | null;
};

type ReplyRow = {
  id: string;
  report_id: string;
  created_by: string | null;
  body: string;
  media: unknown;
  created_at: string;
  edited_at: string | null;
  as_ava: boolean | null;
  section_key: string | null;
  assignee_id: string | null;
  via_email: boolean | null;
  via_whatsapp: boolean | null;
  whatsapp_with: string | null;
};

type ProfileBits = {
  id: string;
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
};

const COLUMNS =
  "id, coach_id, section_key, author_id, author_side, assignee_id, body, media, created_at, updated_at, via_email, via_whatsapp, whatsapp_with";

const REPLY_COLUMNS =
  "id, report_id, created_by, body, media, created_at, edited_at, as_ava, section_key, assignee_id, via_email, via_whatsapp, whatsapp_with";

/** Zander Demo. On 3002 (the same database as live) only this coach gets a Blueprint chat made until job 430 ships. */
const TEST_COACH_ID = "5cb89c87-88a9-4cfc-9f95-9591f74f8529";

/** Zander: who Ava's messages are filed under (a reply needs a person), and the chat's owner if the database gives none. */
const DEFAULT_BCA_ID = "01df174c-646c-4a29-8e76-9d0132735434";

function profileName(rec: ProfileBits, fallback: string): string {
  return rec.full_name?.trim() || [rec.first_name, rec.last_name].filter(Boolean).join(" ").trim() || fallback;
}

/** A Blueprint chat reply in the page chat's shape. A reply with no page sits on the page before it. */
function rowsFromReplies(replies: ReplyRow[], coachId: string): CommentRow[] {
  let lastKey = "about:chat";
  return replies.map((r) => {
    const side = replySide(r, coachId);
    const key = r.section_key || lastKey;
    lastKey = key;
    return {
      id: r.id,
      coach_id: coachId,
      section_key: key,
      author_id: side === "ava" ? null : r.created_by,
      author_side: side,
      assignee_id: r.assignee_id,
      body: r.body,
      media: r.media,
      created_at: r.created_at,
      updated_at: r.edited_at,
      via_email: r.via_email,
      via_whatsapp: r.via_whatsapp,
      whatsapp_with: r.whatsapp_with,
    };
  });
}

async function withAuthors(rows: CommentRow[]): Promise<SectionComment[]> {
  const ids = [
    ...new Set(
      rows.flatMap((r) => [r.author_id, r.assignee_id]).filter((id): id is string => Boolean(id))
    ),
  ];
  const { data } = ids.length
    ? await supabaseAdmin.from("profiles").select("id, full_name, first_name, last_name, avatar_url").in("id", ids)
    : { data: [] };
  const people = new Map(
    (data ?? []).map((p) => {
      const rec = p as ProfileBits;
      return [rec.id, { name: profileName(rec, ""), avatar: rec.avatar_url?.trim() || null }] as const;
    })
  );
  return rows.map((row) => {
    const person = row.author_id ? people.get(row.author_id) : undefined;
    const assignee = row.assignee_id ? people.get(row.assignee_id) : undefined;
    const fallback = row.author_side === "ava" ? "Ava" : row.author_side === "bca" ? "BCA" : "Coach";
    return {
      id: row.id,
      section_key: row.section_key,
      author_id: row.author_id,
      author_side: row.author_side,
      author_name: row.author_side === "ava" ? "Ava" : person?.name || fallback,
      author_avatar_url: row.author_side === "ava" ? null : person?.avatar ?? null,
      assignee_id: row.assignee_id,
      assignee_name: assignee?.name || (row.assignee_id ? "Assigned" : null),
      assignee_avatar_url: assignee?.avatar ?? null,
      body: row.body,
      media: parseStoredCommunityPostMedia(row.media) ?? [],
      created_at: row.created_at,
      updated_at: row.updated_at,
      via_email: Boolean(row.via_email),
      via_whatsapp: Boolean(row.via_whatsapp),
      whatsapp_with: row.whatsapp_with ?? null,
    };
  });
}

/** The coach's Blueprint chat in Support, if it has been made. */
export async function blueprintChatId(coachId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", coachId)
    .eq("topic", BLUEPRINT_CHAT_TOPIC)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.id as string | undefined) ?? null;
}

async function oldComments(coachId: string): Promise<CommentRow[]> {
  const { data, error } = await supabaseAdmin
    .from("practice_section_comments")
    .select(COLUMNS)
    .eq("coach_id", coachId)
    .order("created_at", { ascending: true })
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []) as CommentRow[];
}

async function chatReplies(chatId: string): Promise<ReplyRow[]> {
  const { data, error } = await supabaseAdmin
    .from("community_feedback_replies")
    .select(REPLY_COLUMNS)
    .eq("report_id", chatId)
    .order("created_at", { ascending: true })
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []) as ReplyRow[];
}

/**
 * BCA's Support read marks on the Blueprint chat follow the page chats: just
 * before the oldest coach message BCA hasn't opened on its page, or now.
 */
async function syncAdminReads(coachId: string, chatId: string, adminIds: string[]): Promise<void> {
  if (!adminIds.length) return;
  const [replies, reads, existing] = await Promise.all([
    chatReplies(chatId),
    listSectionReads(coachId, "bca"),
    supabaseAdmin
      .from("support_admin_ticket_reads")
      .select("admin_id, last_read_at")
      .eq("report_id", chatId)
      .in("admin_id", adminIds),
  ]);
  const cursor = adminReadCursor(rowsFromReplies(replies, coachId), reads, new Date().toISOString());
  const had = new Map((existing.data ?? []).map((r) => [String(r.admin_id), String(r.last_read_at)]));
  // Only ever forward: what was read in Support stays read.
  const rows = adminIds
    .filter((id) => !had.get(id) || Date.parse(cursor) > Date.parse(had.get(id)!))
    .map((admin_id) => ({ admin_id, report_id: chatId, last_read_at: cursor }));
  if (!rows.length) return;
  await supabaseAdmin.from("support_admin_ticket_reads").upsert(rows, { onConflict: "admin_id,report_id" });
}

/**
 * The coach's Blueprint chat, made on first use with their earlier page
 * messages copied in (same ids, so links and edits keep working). Returns null
 * on 3002 for any coach but Zander Demo until job 430 ships, so a review there
 * never gives a real coach an extra chat on live.
 */
export async function ensureBlueprintChat(coachId: string, opts: { force?: boolean } = {}): Promise<string | null> {
  const existing = await blueprintChatId(coachId);
  if (existing) return existing;
  if (!opts.force && process.env.NODE_ENV !== "production" && coachId !== TEST_COACH_ID) return null;

  const before = await oldComments(coachId);
  const { data: made, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .insert({
      created_by: coachId,
      topic: BLUEPRINT_CHAT_TOPIC,
      type: "question",
      source: "direct",
      title: BLUEPRINT_CHAT_TITLE,
      details: BLUEPRINT_CHAT_HINT,
      page_path: "/coach/practice",
      context_path: "/coach/practice",
      ...(before[0] ? { created_at: before[0].created_at } : {}),
    })
    .select("id, assigned_to")
    .single();
  if (error || !made) {
    // Made at the same moment by another request: use that one.
    const again = await blueprintChatId(coachId);
    if (again) return again;
    throw new Error(error?.message ?? "Could not make the Blueprint chat.");
  }
  const chatId = made.id as string;
  const filedUnder = (made.assigned_to as string | null) ?? DEFAULT_BCA_ID;

  if (before.length) {
    const { error: copyError } = await supabaseAdmin.from("community_feedback_replies").insert(
      before.map((c) => ({
        id: c.id,
        report_id: chatId,
        created_at: c.created_at,
        created_by: c.author_side === "ava" ? filedUnder : c.author_id ?? (c.author_side === "coach" ? coachId : filedUnder),
        body: c.body.trim() || "(no words)",
        media: c.media ?? null,
        as_ava: c.author_side === "ava",
        section_key: c.section_key,
        assignee_id: c.assignee_id,
        via_email: Boolean(c.via_email),
        via_whatsapp: Boolean(c.via_whatsapp),
        whatsapp_with: c.whatsapp_with ?? null,
        edited_at: c.updated_at,
      }))
    );
    if (copyError) {
      // Leave no half-made chat: the next try starts again.
      await supabaseAdmin.from("community_feedback_reports").delete().eq("id", chatId);
      throw new Error(copyError.message);
    }
  }
  // What BCA has already read on the pages stays read in Support.
  await syncAdminReads(coachId, chatId, await bcaAssigneeIds()).catch(() => null);
  return chatId;
}

/** Every comment on one coach's Blueprint, oldest first. */
export async function listSectionComments(coachId: string): Promise<SectionComment[]> {
  const chatId = await blueprintChatId(coachId);
  const rows = chatId ? rowsFromReplies(await chatReplies(chatId), coachId) : await oldComments(coachId);
  return withAuthors(rows);
}

async function listSectionReads(coachId: string, side: CommentReaderSide): Promise<CommentReads> {
  const { data, error } = await supabaseAdmin
    .from("practice_section_comment_reads")
    .select("section_key, read_at")
    .eq("coach_id", coachId)
    .eq("side", side);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [String(r.section_key), String(r.read_at)]));
}

/** The latest Support read mark any admin has on each chat. */
async function supportReadsByChat(chatIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!chatIds.length) return out;
  const { data } = await supabaseAdmin
    .from("support_admin_ticket_reads")
    .select("report_id, last_read_at")
    .in("report_id", chatIds);
  for (const r of data ?? []) {
    const id = String(r.report_id);
    const at = String(r.last_read_at);
    const had = out.get(id);
    if (!had || Date.parse(at) > Date.parse(had)) out.set(id, at);
  }
  return out;
}

/** A page counts as read for BCA when opened on the page, or when the whole chat was read in Support after. */
function withSupportRead(reads: CommentReads, keys: Iterable<string>, supportRead: string | undefined): CommentReads {
  if (!supportRead) return reads;
  const out: CommentReads = { ...reads };
  for (const key of keys) {
    if (!out[key] || Date.parse(supportRead) > Date.parse(out[key])) out[key] = supportRead;
  }
  return out;
}

export async function listCommentReads(coachId: string, side: CommentReaderSide): Promise<CommentReads> {
  const reads = await listSectionReads(coachId, side);
  if (side !== "bca") return reads;
  const chatId = await blueprintChatId(coachId);
  if (!chatId) return reads;
  const [supportRead, replies] = await Promise.all([
    supportReadsByChat([chatId]).then((m) => m.get(chatId)),
    chatReplies(chatId),
  ]);
  return withSupportRead(reads, rowsFromReplies(replies, coachId).map((r) => r.section_key), supportRead);
}

export async function markSectionRead(
  coachId: string,
  side: CommentReaderSide,
  sectionKey: string,
  readerId?: string | null
): Promise<string> {
  const readAt = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from("practice_section_comment_reads")
    .upsert({ coach_id: coachId, side, section_key: sectionKey, read_at: readAt }, { onConflict: "coach_id,side,section_key" });
  if (error) throw new Error(error.message);
  // BCA read it on the page: the Support inbox agrees.
  if (side === "bca" && readerId) {
    const chatId = await blueprintChatId(coachId).catch(() => null);
    if (chatId) await syncAdminReads(coachId, chatId, [readerId]).catch(() => null);
  }
  return readAt;
}

export async function addSectionComment(opts: {
  coachId: string;
  sectionKey: string;
  authorId: string | null;
  side: CommentAuthorSide;
  body: string;
  media?: CommunityPostMediaItem[];
}): Promise<SectionComment> {
  const chatId = await ensureBlueprintChat(opts.coachId);
  let row: CommentRow;
  if (chatId) {
    const { data, error } = await supabaseAdmin
      .from("community_feedback_replies")
      .insert({
        report_id: chatId,
        created_by: opts.side === "ava" ? DEFAULT_BCA_ID : opts.authorId ?? (opts.side === "coach" ? opts.coachId : DEFAULT_BCA_ID),
        as_ava: opts.side === "ava",
        section_key: opts.sectionKey,
        body: opts.body,
        media: opts.media?.length ? opts.media : null,
      })
      .select(REPLY_COLUMNS)
      .single();
    if (error || !data) throw new Error(error?.message ?? "Could not save the comment.");
    [row] = rowsFromReplies([data as ReplyRow], opts.coachId);
  } else {
    const { data, error } = await supabaseAdmin
      .from("practice_section_comments")
      .insert({
        coach_id: opts.coachId,
        section_key: opts.sectionKey,
        author_id: opts.authorId,
        author_side: opts.side,
        body: opts.body,
        media: opts.media?.length ? opts.media : null,
      })
      .select(COLUMNS)
      .single();
    if (error || !data) throw new Error(error?.message ?? "Could not save the comment.");
    row = data as CommentRow;
  }
  // Writing in a thread means you have read it.
  if (opts.side !== "ava") await markSectionRead(opts.coachId, opts.side, opts.sectionKey);
  const [comment] = await withAuthors([row]);
  return comment;
}

/**
 * Ava's note to BCA (16 Dec): a staff-only note on the coach's Blueprint chat
 * in Support, never a page message the coach sees. The chat goes to BCA to do
 * unless BCA already has it in hand. False on 3002 for a coach with no chat.
 */
export async function addAvaNoteForBca(opts: { coachId: string; sectionKey: string; body: string }): Promise<boolean> {
  const chatId = await ensureBlueprintChat(opts.coachId);
  if (!chatId) return false;
  const { error } = await supabaseAdmin.from("support_ticket_internal_notes").insert({
    report_id: chatId,
    created_by: DEFAULT_BCA_ID,
    as_ava: true,
    section_key: opts.sectionKey,
    body: opts.body,
  });
  if (error) throw new Error(error.message);
  await supabaseAdmin
    .from("community_feedback_reports")
    .update({ status: "open" })
    .eq("id", chatId)
    .in("status", ["waiting_reply", "review", "resolved"]);
  return true;
}

/** Change one message, in the Blueprint chat or (before it was made) the old table. */
async function updateComment(
  coachId: string,
  id: string,
  patch: Record<string, unknown>,
  replyPatch: Record<string, unknown> = patch
): Promise<CommentRow | null> {
  const chatId = await blueprintChatId(coachId);
  if (chatId) {
    const { data, error } = await supabaseAdmin
      .from("community_feedback_replies")
      .update(replyPatch)
      .eq("report_id", chatId)
      .eq("id", id)
      .select(REPLY_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? rowsFromReplies([data as ReplyRow], coachId)[0] : null;
  }
  const { data, error } = await supabaseAdmin
    .from("practice_section_comments")
    .update(patch)
    .eq("coach_id", coachId)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CommentRow | null) ?? null;
}

/** Note on a message how else it went out: by email, on WhatsApp (9 Dec). */
export async function markCommentSent(
  coachId: string,
  id: string,
  sent: { email?: boolean; whatsappWith?: string | null }
): Promise<SectionComment | null> {
  const patch: Record<string, unknown> = {};
  if (sent.email) patch.via_email = true;
  if (sent.whatsappWith !== undefined) {
    patch.via_whatsapp = true;
    patch.whatsapp_with = sent.whatsappWith;
  }
  if (!Object.keys(patch).length) return null;
  const row = await updateComment(coachId, id, patch).catch(() => null);
  if (!row) return null;
  const [comment] = await withAuthors([row]);
  return comment;
}

/** WhatsApp didn't go after all: take the mark off again. */
export async function unmarkCommentWhatsApp(coachId: string, id: string): Promise<void> {
  await updateComment(coachId, id, { via_whatsapp: false, whatsapp_with: null }).catch(() => null);
}

/** Pam and Zander, in that order. Other admin accounts are not assignees. */
const BCA_ASSIGNEE_EMAILS = ["pam@businesscoachacademy.com", "zander@businesscoachacademy.com"] as const;

let bcaAssigneeIdsPromise: Promise<string[]> | null = null;

async function loadBcaAssigneeIds(): Promise<string[]> {
  const wanted = new Set<string>(BCA_ASSIGNEE_EMAILS);
  const found = new Map<string, string>();
  for (let page = 1; page <= 5 && found.size < wanted.size; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const users = data.users ?? [];
    for (const user of users) {
      const email = user.email?.trim().toLowerCase();
      if (email && wanted.has(email)) found.set(email, user.id);
    }
    if (users.length < 200) break;
  }
  return BCA_ASSIGNEE_EMAILS.flatMap((email) => {
    const id = found.get(email);
    return id ? [id] : [];
  });
}

function bcaAssigneeIds(): Promise<string[]> {
  if (!bcaAssigneeIdsPromise) {
    bcaAssigneeIdsPromise = loadBcaAssigneeIds().catch((err) => {
      bcaAssigneeIdsPromise = null;
      throw err;
    });
  }
  return bcaAssigneeIdsPromise;
}

/** The coach on this blueprint, then Pam and Zander. A person is listed once. */
export async function listCommentPeople(coachId: string): Promise<CommentPerson[]> {
  const [coachRes, staffIds] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, full_name, first_name, last_name, avatar_url").eq("id", coachId).maybeSingle(),
    bcaAssigneeIds(),
  ]);
  if (coachRes.error) throw new Error(coachRes.error.message);

  const people: CommentPerson[] = [];
  const coach = coachRes.data as ProfileBits | null;
  if (coach) {
    people.push({
      id: coach.id,
      name: profileName(coach, "Coach"),
      avatar_url: coach.avatar_url?.trim() || null,
      side: "coach",
    });
  }

  const extraIds = staffIds.filter((id) => id !== coach?.id);
  if (!extraIds.length) return people;
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, first_name, last_name, avatar_url")
    .in("id", extraIds);
  if (error) throw new Error(error.message);
  const byId = new Map((data ?? []).map((row) => [(row as ProfileBits).id, row as ProfileBits]));
  for (const id of extraIds) {
    const profile = byId.get(id);
    if (!profile) continue;
    people.push({
      id,
      name: profileName(profile, "BCA"),
      avatar_url: profile.avatar_url?.trim() || null,
      side: "bca",
    });
  }
  return people;
}

export async function findSectionComment(
  coachId: string,
  commentId: string
): Promise<Pick<CommentRow, "id" | "author_id" | "author_side"> | null> {
  const chatId = await blueprintChatId(coachId);
  if (chatId) {
    const { data, error } = await supabaseAdmin
      .from("community_feedback_replies")
      .select(REPLY_COLUMNS)
      .eq("report_id", chatId)
      .eq("id", commentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const [row] = rowsFromReplies([data as ReplyRow], coachId);
    return { id: row.id, author_id: row.author_id, author_side: row.author_side };
  }
  const { data, error } = await supabaseAdmin
    .from("practice_section_comments")
    .select("id, author_id, author_side")
    .eq("coach_id", coachId)
    .eq("id", commentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Pick<CommentRow, "id" | "author_id" | "author_side"> | null) ?? null;
}

export async function editSectionComment(coachId: string, commentId: string, body: string): Promise<SectionComment | null> {
  // Support marks the edit itself (edited_at) when the words change.
  const row = await updateComment(coachId, commentId, { body, updated_at: new Date().toISOString() }, { body });
  if (!row) return null;
  const [comment] = await withAuthors([row]);
  return comment;
}

export async function assignSectionComment(
  coachId: string,
  commentId: string,
  assigneeId: string | null
): Promise<SectionComment | null> {
  const row = await updateComment(coachId, commentId, { assignee_id: assigneeId });
  if (!row) return null;
  const [comment] = await withAuthors([row]);
  return comment;
}

export async function deleteSectionComment(coachId: string, commentId: string): Promise<boolean> {
  const chatId = await blueprintChatId(coachId);
  const { data, error } = chatId
    ? await supabaseAdmin
        .from("community_feedback_replies")
        .delete()
        .eq("report_id", chatId)
        .eq("id", commentId)
        .select("id")
    : await supabaseAdmin
        .from("practice_section_comments")
        .delete()
        .eq("coach_id", coachId)
        .eq("id", commentId)
        .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** How many messages Ava has put on this coach's pages since then. */
export async function avaPageMessagesSince(coachId: string, since: string): Promise<number> {
  const chatId = await blueprintChatId(coachId);
  const { count } = chatId
    ? await supabaseAdmin
        .from("community_feedback_replies")
        .select("id", { count: "exact", head: true })
        .eq("report_id", chatId)
        .eq("as_ava", true)
        .gte("created_at", since)
    : await supabaseAdmin
        .from("practice_section_comments")
        .select("id", { count: "exact", head: true })
        .eq("coach_id", coachId)
        .eq("author_side", "ava")
        .gte("created_at", since);
  return count ?? 0;
}

type CommentHead = Pick<CommentRow, "coach_id" | "section_key" | "author_side" | "created_at">;

/** Light rows for many coaches at once, for the admin overview. No bodies. */
export async function commentHeadsForCoaches(
  coachIds: string[]
): Promise<{ comments: CommentHead[]; reads: { coach_id: string; section_key: string; read_at: string }[] }> {
  if (!coachIds.length) return { comments: [], reads: [] };
  const [chatsRes, readsRes] = await Promise.all([
    supabaseAdmin
      .from("community_feedback_reports")
      .select("id, created_by")
      .eq("topic", BLUEPRINT_CHAT_TOPIC)
      .in("created_by", coachIds),
    supabaseAdmin
      .from("practice_section_comment_reads")
      .select("coach_id, section_key, read_at")
      .in("coach_id", coachIds)
      .eq("side", "bca"),
  ]);
  if (chatsRes.error) throw new Error(chatsRes.error.message);
  if (readsRes.error) throw new Error(readsRes.error.message);
  const coachOfChat = new Map((chatsRes.data ?? []).map((c) => [String(c.id), String(c.created_by)]));
  const chatIds = [...coachOfChat.keys()];
  const withoutChat = coachIds.filter((id) => ![...coachOfChat.values()].includes(id));

  const [replies, old, supportReads] = await Promise.all([
    chatIds.length
      ? supabaseAdmin
          .from("community_feedback_replies")
          .select("report_id, created_by, as_ava, section_key, created_at")
          .in("report_id", chatIds)
          .order("created_at", { ascending: true })
          .limit(20000)
      : Promise.resolve({ data: [], error: null }),
    withoutChat.length
      ? supabaseAdmin
          .from("practice_section_comments")
          .select("coach_id, section_key, author_side, created_at")
          .in("coach_id", withoutChat)
          .limit(20000)
      : Promise.resolve({ data: [], error: null }),
    supportReadsByChat(chatIds),
  ]);
  if (replies.error) throw new Error(replies.error.message);
  if (old.error) throw new Error(old.error.message);

  const comments: CommentHead[] = [...((old.data ?? []) as CommentHead[])];
  const byChat = new Map<string, ReplyRow[]>();
  for (const r of (replies.data ?? []) as ReplyRow[]) {
    byChat.set(r.report_id, [...(byChat.get(r.report_id) ?? []), r]);
  }
  const reads = (readsRes.data ?? []).map((r) => ({
    coach_id: String(r.coach_id),
    section_key: String(r.section_key),
    read_at: String(r.read_at),
  }));
  for (const [chatId, rows] of byChat) {
    const coachId = coachOfChat.get(chatId)!;
    const heads = rowsFromReplies(rows, coachId);
    comments.push(...heads.map(({ coach_id, section_key, author_side, created_at }) => ({ coach_id, section_key, author_side, created_at })));
    // Read in Support counts as read on the pages too.
    const mine = Object.fromEntries(reads.filter((r) => r.coach_id === coachId).map((r) => [r.section_key, r.read_at]));
    const merged = withSupportRead(mine, heads.map((h) => h.section_key), supportReads.get(chatId));
    for (const [section_key, read_at] of Object.entries(merged)) {
      if (mine[section_key] === read_at) continue;
      const i = reads.findIndex((r) => r.coach_id === coachId && r.section_key === section_key);
      if (i >= 0) reads[i] = { coach_id: coachId, section_key, read_at };
      else reads.push({ coach_id: coachId, section_key, read_at });
    }
  }
  return { comments, reads };
}
