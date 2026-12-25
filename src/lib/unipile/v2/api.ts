/**
 * Unipile v2 calls with the same answers as v1's. `unipile/client.ts` sends an
 * account here when its id is a v2 id. Nothing else should import this file.
 */

import type { UnipileResult } from "@/lib/unipile/client";
import { salesNavLeadListId } from "@/lib/salesNavigator/classifySalesNavUrl";
import { decodeUnipileSearchCursor, salesNavUrlForUnipile } from "@/lib/unipile/linkedinSearchCursor";
import {
  adaptAccount,
  adaptAttendee,
  adaptChat,
  adaptComment,
  adaptCompany,
  adaptEmail,
  adaptList,
  adaptMessage,
  adaptPost,
  adaptProfile,
  adaptReaction,
  adaptReceivedInvitation,
  adaptRelation,
  adaptSearchPerson,
  adaptSentInvitation,
  chatAttendees,
  wrapLinkedInPostId,
} from "@/lib/unipile/v2/adapt";
import { unipileV2Fetch, unipileV2FetchBinary, v2OurId, v2Path, v2Query } from "@/lib/unipile/v2/http";

type Rec = Record<string, unknown>;
type Page<T> = { items: T[]; cursor: string | null; total_count?: number };
type Call = { timeoutMs?: number };
type NamedFile = { blob: Blob; filename: string };

function mapped<A, B>(res: UnipileResult<A>, to: (data: A) => B): UnipileResult<B> {
  if (!res.ok) return res as unknown as UnipileResult<B>;
  return { ok: true, status: res.status, data: to(res.data as A), raw: res.raw };
}

const asText = (v: unknown): string => (typeof v === "string" ? v : "");
const firstId = (v: unknown): string | undefined =>
  asText(Array.isArray(v) ? v[0] : v) || undefined;

/** Pages after the first take only the cursor: v2 refuses the filters sent again. */
const pageQuery = (
  input: { limit?: number; cursor?: string | null },
  filters: Parameters<typeof v2Query>[0] = {}
) =>
  v2Query(
    input.cursor
      ? { cursor: input.cursor, limit: input.limit }
      : { ...filters, limit: input.limit }
  );

async function toAttachment(file: NamedFile): Promise<Rec> {
  return {
    content: Buffer.from(await file.blob.arrayBuffer()).toString("base64"),
    content_type: file.blob.type || "application/octet-stream",
    filename: file.filename,
  };
}

// Accounts

export async function v2GetAccount(accountId: string) {
  return mapped(
    await unipileV2Fetch<Rec>("GET", `/accounts/${encodeURIComponent(accountId)}`),
    adaptAccount
  );
}

export async function v2DeleteAccount(accountId: string) {
  return unipileV2Fetch<{ object?: string }>(
    "DELETE",
    `/accounts/${encodeURIComponent(accountId)}`
  );
}

/** The v2 copy of a v1 account, signed in or not. */
export async function v2CopyOf(v1AccountId: string): Promise<string | null> {
  const listed = await v2ListAccounts();
  if (!listed.ok) throw new Error(`v2 accounts: ${listed.error ?? listed.status}`);
  const copy = listed.data?.items.find(
    (a) => (a.metadata as { v1_account_id?: string } | undefined)?.v1_account_id === v1AccountId
  );
  return copy?.id ?? null;
}

export async function v2ListAccounts(): Promise<
  UnipileResult<{ items: Array<ReturnType<typeof adaptAccount>> }>
> {
  const items: Array<ReturnType<typeof adaptAccount>> = [];
  for (let page = 0; page < 20; page += 1) {
    const res = await unipileV2Fetch<{ data?: Rec[]; has_more?: boolean }>(
      "GET",
      `/accounts/${v2Query({ offset: items.length || undefined, limit: 100 })}`
    );
    if (!res.ok) return res as unknown as UnipileResult<{ items: typeof items }>;
    const rows = res.data?.data ?? [];
    items.push(...rows.map(adaptAccount));
    if (!res.data?.has_more || !rows.length) break;
  }
  return { ok: true, status: 200, data: { items } };
}

/** An account's provider never changes, so one lookup per server is enough. */
const providers = new Map<string, string>();
async function providerOf(accountId: string): Promise<string> {
  const known = providers.get(accountId);
  if (known) return known;
  const res = await v2GetAccount(accountId);
  const provider = asText((res.data as Rec | undefined)?.provider);
  if (provider) providers.set(accountId, provider);
  return provider;
}

// Profiles, invites and connections

/**
 * Work history is asked for as a preview: enough for job and company in a
 * message, and LinkedIn slows accounts that ask for full sections often.
 */
export async function v2GetProfile(accountId: string, userId: string) {
  const sections =
    (await providerOf(accountId)) === "linkedin" ? "linkedin_experience_preview" : undefined;
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(accountId, "users", userId)}${v2Query({ with_sections: sections })}`
    ),
    (p) => adaptProfile(p)
  );
}

/** The visit step: v2 reports a visit with a token that comes with the profile. */
export async function v2VisitProfile(accountId: string, userId: string) {
  const profile = await v2GetProfile(accountId, userId);
  if (!profile.ok) return profile;
  const token = asText((profile.data?.specifics as Rec | undefined)?.notify_visit_token);
  if (!token) return { ok: false, status: 422, error: "LinkedIn gave no way to visit this profile." };
  const visit = await unipileV2Fetch<Rec>(
    "POST",
    `${v2Path(accountId, "users", "visit-profile")}${v2Query({ token })}`
  );
  return visit.ok ? profile : mapped(visit, (v) => v);
}

export async function v2Follow(accountId: string, userId: string) {
  return unipileV2Fetch<{ object?: string; invitation_id?: string }>(
    "POST",
    v2Path(accountId, "users", "me", "follow", userId)
  );
}

/**
 * v2 answers "sent" even when the two are already connected, where v1 refused.
 * The campaign needs that refusal to move on to the first message, so look first.
 */
export async function v2SendInvitation(input: {
  account_id: string;
  provider_id: string;
  message?: string;
}): Promise<UnipileResult<{ object: string; invitation_id: string }>> {
  const profile = await v2GetProfile(input.account_id, input.provider_id);
  if (!profile.ok) return profile as unknown as UnipileResult<never>;
  if (profile.data?.network_distance === "FIRST_DEGREE") {
    return {
      ok: false,
      status: 422,
      error: "already_connected",
      raw: { type: "errors/already_connected" },
    };
  }
  return mapped(
    await unipileV2Fetch<Rec>(
      "POST",
      v2Path(input.account_id, "users", "me", "relation-requests"),
      {
        user_id: input.provider_id,
        ...(input.message ? { message: input.message.slice(0, 300) } : {}),
      }
    ),
    (r) => ({ object: "UserInvitationSent", invitation_id: asText(r.id) })
  );
}

async function relationRequests<T>(
  input: { account_id: string; limit?: number; cursor?: string | null } & Call,
  type: "sent" | "received",
  each: (r: Rec) => T
): Promise<UnipileResult<Page<T>>> {
  // Paged by offset. `type` is a required field here, so it goes on every page.
  const offset = Number(input.cursor) || 0;
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 100)));
  const res = await unipileV2Fetch<{ data?: Rec[]; total_count?: number }>(
    "GET",
    `${v2Path(input.account_id, "users", "me", "relation-requests")}${v2Query({
      type,
      offset: offset || undefined,
      limit,
    })}`,
    undefined,
    { timeoutMs: input.timeoutMs ?? 12_000 }
  );
  return mapped(res, (page) => {
    const { items } = adaptList(page, each);
    const seen = offset + items.length;
    const more =
      typeof page.total_count === "number" ? seen < page.total_count : items.length === limit;
    return { items, cursor: items.length && more ? String(seen) : null };
  });
}

export const v2ListSentInvitations = (
  input: { account_id: string; limit?: number; cursor?: string | null } & Call
) => relationRequests(input, "sent", adaptSentInvitation);

export const v2ListReceivedInvitations = (
  input: { account_id: string; limit?: number; cursor?: string | null } & Call
) => relationRequests(input, "received", adaptReceivedInvitation);

export async function v2CancelInvitation(accountId: string, requestId: string) {
  return unipileV2Fetch<{ object?: string }>(
    "POST",
    v2Path(accountId, "users", "me", "relation-requests", requestId, "cancel")
  );
}

export async function v2ListRelations(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
}) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(input.account_id, "users", "me", "relations")}${pageQuery(input)}`,
      undefined,
      { timeoutMs: 30_000 }
    ),
    (page) => adaptList(page, adaptRelation)
  );
}

// Chats and messages

/** LinkedIn sorts chats into inboxes; new and listed chats use the main one. */
async function chatsPath(accountId: string, inbox = "CLASSIC_PRIMARY"): Promise<string> {
  return (await providerOf(accountId)) === "linkedin"
    ? v2Path(accountId, "inboxes", inbox, "chats")
    : v2Path(accountId, "chats");
}

export async function v2ListChats(
  input: {
    account_id: string;
    limit?: number;
    cursor?: string | null;
    after?: string | null;
  } & Call
) {
  const page = async (inbox?: string) =>
    mapped(
      await unipileV2Fetch<Rec>(
        "GET",
        `${await chatsPath(input.account_id, inbox)}${pageQuery(input, { after: input.after })}`,
        undefined,
        { timeoutMs: input.timeoutMs }
      ),
      (p) => adaptList(p, (c) => adaptChat(c, input.account_id))
    );
  const chats = await page();
  // v1 listed Sales Navigator chats with the rest. Not everyone has it, so a refusal is fine.
  if (chats.ok && !input.cursor && (await providerOf(input.account_id)) === "linkedin") {
    const more = await page("SALES_NAVIGATOR_PRIMARY");
    chats.data?.items.push(...(more.data?.items ?? []));
  }
  return chats;
}

export async function v2GetChat(accountId: string, chatId: string) {
  return mapped(
    await unipileV2Fetch<Rec>("GET", v2Path(accountId, "chats", chatId)),
    (c) => adaptChat(c, accountId)
  );
}

/** The one-to-one chat with this person, or null when there is none. */
export async function v2FindChatWithUser(
  accountId: string,
  userId: string
): Promise<UnipileResult<string | null>> {
  const res = await unipileV2Fetch<{ data?: Array<{ chat_id?: string }> }>(
    "GET",
    v2Path(accountId, "users", userId, "chat")
  );
  if (!res.ok && res.status === 404) return { ok: true, status: 200, data: null };
  return mapped(res, (r) => v2OurId(accountId, r.data?.[0]?.chat_id) ?? null);
}

export async function v2ListChatAttendees(accountId: string, chatId: string) {
  const chat = await v2GetChat(accountId, chatId);
  if (!chat.ok) return chat as unknown as UnipileResult<Page<Rec>>;
  const known = chatAttendees(chat.raw);
  if (known.length) return mapped(chat, (): Page<Rec> => ({ items: known, cursor: null }));
  const provider = (chat.data as Rec).provider;
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(accountId, "chats", chatId, "participants")}${v2Query({ limit: 20 })}`
    ),
    (page) =>
      adaptList(page, (p) => adaptAttendee(p.user, provider, p.is_self === true)) as Page<Rec>
  );
}

export async function v2ListMessages(
  input: { account_id: string; chat_id: string; limit?: number; cursor?: string | null } & Call
) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(input.account_id, "chats", input.chat_id, "messages")}${pageQuery(input)}`,
      undefined,
      { timeoutMs: input.timeoutMs }
    ),
    (page) => adaptList(page, (m) => adaptMessage(m, input.account_id))
  );
}

export async function v2StartChat(input: {
  account_id: string;
  attendees_ids: string[];
  text: string;
  inmail?: boolean;
}) {
  const res = await unipileV2Fetch<Rec>("POST", `${await chatsPath(input.account_id)}/send`, {
    users_ids: input.attendees_ids,
    text: input.text,
    ...(input.inmail ? { specifics: { linkedin: { classic: { inmail: true } } } } : {}),
  });
  // An Open Profile message LinkedIn won't take: the campaign sends an invite instead.
  if (input.inmail && [400, 403, 409, 422].includes(res.status)) {
    const v2Type = asText((res.raw as Rec | undefined)?.v2_type);
    if (v2Type.startsWith("provider/")) {
      return { ...res, raw: { ...(res.raw as Rec), type: "errors/not_allowed_inmail" } } as UnipileResult<never>;
    }
  }
  return mapped(
    res,
    (r) => ({
      object: "ChatStarted",
      chat_id: v2OurId(input.account_id, r.chat_id),
      message_id: v2OurId(input.account_id, firstId(r.message_id)),
    })
  );
}

export async function v2SendMessage(input: {
  account_id: string;
  chat_id: string;
  text?: string;
  attachments?: NamedFile[];
  voice_message?: NamedFile;
  video_message?: NamedFile;
}) {
  const files: Rec[] = await Promise.all((input.attachments ?? []).map(toAttachment));
  if (input.voice_message) {
    files.push({ ...(await toAttachment(input.voice_message)), send_mode: "native", voice_note: true });
  }
  if (input.video_message) {
    files.push({ ...(await toAttachment(input.video_message)), send_mode: "native" });
  }
  const res = await unipileV2Fetch<Rec>(
    "POST",
    v2Path(input.account_id, "chats", input.chat_id, "messages", "send"),
    { text: (input.text ?? "").trim(), ...(files.length ? { attachments: files } : {}) }
  );
  // LinkedIn refusing this message, not the account: v1 called it an invalid
  // message, which the sender reads for people who haven't answered an InMail.
  const v2Type = asText((res.raw as Rec | undefined)?.v2_type);
  if (/^provider\/(insufficient_permissions|access_restricted|unprocessable_entity)$/.test(v2Type)) {
    return { ...res, error: `Invalid message. ${res.error}` } as UnipileResult<never>;
  }
  return mapped(res, (r) => ({
    object: "MessageSent",
    message_id: v2OurId(input.account_id, firstId(r.message_id)),
  }));
}

type MessageRef = { account_id: string; chat_id: string; message_id: string };
const messagePath = (m: MessageRef, ...rest: string[]) =>
  v2Path(m.account_id, "chats", m.chat_id, "messages", m.message_id, ...rest);

export async function v2GetMessage(ref: MessageRef) {
  return mapped(await unipileV2Fetch<Rec>("GET", messagePath(ref)), (m) =>
    adaptMessage(m, ref.account_id)
  );
}

export async function v2EditMessage(ref: MessageRef, text: string) {
  return unipileV2Fetch<{ object?: string }>("POST", messagePath(ref, "modify"), { text });
}

export async function v2DeleteMessage(ref: MessageRef) {
  return unipileV2Fetch<{ object?: string }>("DELETE", messagePath(ref));
}

/** v1 took a reaction off with an empty one; v2 wants to be told which. */
export async function v2ReactMessage(
  ref: MessageRef,
  reaction: string
): Promise<UnipileResult<{ object?: string }>> {
  const path = messagePath(ref, "reactions");
  if (reaction) return unipileV2Fetch("POST", path, { reaction });
  const held = await unipileV2Fetch<{ data?: Array<{ value?: string; is_sender?: boolean }> }>(
    "GET",
    path
  );
  if (!held.ok) return held as unknown as UnipileResult<{ object?: string }>;
  const mine = (held.data?.data ?? []).find((r) => r.is_sender)?.value;
  if (!mine) return { ok: true, status: 200, data: {} };
  return unipileV2Fetch("DELETE", path, { reaction: mine });
}

export async function v2MessageAttachment(
  ref: MessageRef,
  attachmentId: string,
  maxBytes?: number
) {
  return unipileV2FetchBinary(messagePath(ref, "attachments", attachmentId), {
    timeoutMs: 25_000,
    maxBytes,
  });
}

// Posts

export async function v2ListUserPosts(input: {
  account_id: string;
  identifier: string;
  limit?: number;
  cursor?: string | null;
}) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(input.account_id, "users", input.identifier, "posts")}${pageQuery(input)}`
    ),
    (page) => adaptList(page, adaptPost)
  );
}

async function postPath(accountId: string, postId: string, ...rest: string[]): Promise<string> {
  const id = (await providerOf(accountId)) === "linkedin" ? wrapLinkedInPostId(postId) : postId;
  return v2Path(accountId, "posts", id, ...rest);
}

export async function v2GetPost(accountId: string, postId: string) {
  return mapped(
    await unipileV2Fetch<Rec>("GET", await postPath(accountId, postId)),
    adaptPost
  );
}

export async function v2ListPostActivity(
  kind: "comments" | "reactions",
  input: { account_id: string; post_id: string; limit?: number; cursor?: string | null }
) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${await postPath(input.account_id, input.post_id, kind)}${pageQuery(input)}`
    ),
    (page) => adaptList(page, kind === "comments" ? adaptComment : adaptReaction)
  );
}

export async function v2CommentPost(accountId: string, postId: string, text: string) {
  return mapped(
    await unipileV2Fetch<Rec>("POST", await postPath(accountId, postId, "comments"), { text }),
    (c) => ({ object: "CommentSent", comment_id: asText(c.id) || undefined })
  );
}

export async function v2ReactPost(accountId: string, postId: string, reaction: string) {
  const provider = (await providerOf(accountId)) || "linkedin";
  return unipileV2Fetch<{ object?: string }>(
    "POST",
    await postPath(accountId, postId, "reactions"),
    { reaction: `${provider}_${reaction}` }
  );
}

/** v2 has no link field: LinkedIn makes the preview from a link in the text. */
export async function v2CreatePost(input: {
  account_id: string;
  text: string;
  attachments?: NamedFile[];
  external_link?: string | null;
  as_organization?: string | null;
  repost?: string | null;
}) {
  const link = input.external_link?.trim();
  const text = link && !input.text.includes(link) ? `${input.text}\n\n${link}` : input.text;
  const files = await Promise.all((input.attachments ?? []).map(toAttachment));
  return mapped(
    await unipileV2Fetch<Rec>("POST", v2Path(input.account_id, "posts"), {
      text,
      ...(files.length ? { attachments: files } : {}),
      ...(input.as_organization ? { post_as: input.as_organization } : {}),
      ...(input.repost ? { quoted_post_id: wrapLinkedInPostId(input.repost) } : {}),
    }),
    (p) => ({
      object: "PostCreated",
      // Still processing on LinkedIn's side: the post sits inside the draft.
      post_id: asText(adaptPost(p.draft_id ? p.post : p).id) || null,
    })
  );
}

// LinkedIn search and pages

/** Sales Navigator gives at most 50 people a page on v2, LinkedIn's own search 100. */
const SALES_NAV_PAGE = 50;
const CLASSIC_PAGE = 100;

/** Our own cursor (place in the list plus the search), the same one the importer writes. */
export async function v2LinkedInSearch(
  input: {
    account_id: string;
    cursor?: string | null;
    url?: string;
    keywords?: string;
    limit?: number;
  } & Call
) {
  const from = input.cursor ? decodeUnipileSearchCursor(input.cursor) : null;
  const url = asText(from?.url) || input.url?.trim() || "";
  const keywords = asText(from?.keywords) || input.keywords?.trim() || "";
  if (!url && !keywords) {
    return { ok: false as const, status: 400, error: "Start this search again from its link." };
  }
  const sales = /linkedin\.com\/sales\//i.test(url);
  const listId = salesNavLeadListId(url);
  const offset = Math.max(0, Number(from?.start) || 0);
  const limit = Math.min(
    sales ? SALES_NAV_PAGE : CLASSIC_PAGE,
    Math.max(1, Math.floor(input.limit ?? (Number(from?.limit) || 25)))
  );
  const path = listId
    ? v2Path(input.account_id, "linkedin", "sales-navigator", "lead-lists", listId)
    : url
    ? v2Path(input.account_id, "linkedin", ...(sales ? ["sales-navigator"] : []), "search")
    : v2Path(input.account_id, "linkedin", "search", "people");
  const res = await unipileV2Fetch<{ data?: Rec[]; total_count?: number }>(
    "POST",
    `${path}${v2Query({ offset: offset || undefined, limit })}`,
    listId ? {} : url ? { url: salesNavUrlForUnipile(url) } : { keywords },
    { timeoutMs: input.timeoutMs ?? 45_000 }
  );
  return mapped(res, (page) => {
    const { items } = adaptList(page, (p) => adaptSearchPerson(p));
    const total = typeof page.total_count === "number" ? page.total_count : null;
    const seen = offset + items.length;
    const more = items.length > 0 && (total == null ? items.length === limit : seen < total);
    const cursor = more
      ? Buffer.from(
          JSON.stringify({
            account_id: input.account_id,
            limit,
            start: seen,
            ...(url ? { url } : { keywords }),
          })
        ).toString("base64")
      : null;
    return { items, cursor, paging: { start: offset, page_count: items.length, total_count: total } };
  });
}

export async function v2LeadLists(accountId: string) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(accountId, "linkedin", "sales-navigator", "lead-lists")}${v2Query({ limit: 100 })}`,
      undefined,
      { timeoutMs: 20_000 }
    ),
    (page) =>
      adaptList(page, (l) => ({
        // The number in the list's own link; v2 puts LEAD_ in front.
        id: asText(l.id).replace(/^LEAD_/, ""),
        name: asText(l.name) || "Lead list",
        count: typeof l.items_count === "number" ? l.items_count : null,
      })).items
  );
}

export async function v2SavedPeopleSearches(accountId: string, timeoutMs?: number) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(accountId, "linkedin", "sales-navigator", "search", "parameters")}${v2Query({
        type: "SAVED_PEOPLE_SEARCH",
        limit: 100,
      })}`,
      undefined,
      { timeoutMs }
    ),
    (page) => ({
      items: adaptList(page, (i) => ({ id: asText(i.id), title: asText(i.name) || null })).items,
    })
  );
}

export async function v2GetCompany(accountId: string, companyId: string, timeoutMs?: number) {
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      v2Path(accountId, "linkedin", "company", companyId),
      undefined,
      { timeoutMs }
    ),
    adaptCompany
  );
}

export async function v2LinkedInRaw(accountId: string, url: string, options: Call & { maxBytes?: number }) {
  return unipileV2Fetch<{ object?: string; data?: unknown }>(
    "POST",
    `${v2Path(accountId, "linkedin")}/`,
    { url, method: "GET" },
    options
  );
}

// Email

type Folder = { id: string; name: string; role?: string };
const FOLDERS_FRESH_MS = 60 * 60 * 1000;
const folderLists = new Map<string, { at: number; folders: Folder[] }>();

async function foldersOf(accountId: string): Promise<Folder[]> {
  const held = folderLists.get(accountId);
  if (held && Date.now() - held.at < FOLDERS_FRESH_MS) return held.folders;
  const folders: Folder[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const res: UnipileResult<Rec> = await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(accountId, "folders")}${pageQuery({ limit: 100, cursor })}`
    );
    if (!res.ok) return held?.folders ?? folders;
    const list = adaptList(res.data, (f) => ({
      id: asText(f.id),
      name: asText(f.name),
      role: asText(f.role) || undefined,
    }));
    folders.push(...list.items);
    cursor = list.cursor;
    if (!cursor) break;
  }
  folderLists.set(accountId, { at: Date.now(), folders });
  return folders;
}

export async function v2EmailRoles(accountId: string) {
  const roles = new Map((await foldersOf(accountId)).map((f) => [f.id, f.role]));
  return (folderId: string) => roles.get(folderId);
}

export async function v2ListEmails(
  input: {
    account_id: string;
    limit?: number;
    cursor?: string | null;
    meta_only?: boolean;
    thread_id?: string | null;
    after?: string | null;
  } & Call
) {
  const roleOf = await v2EmailRoles(input.account_id);
  const options = { timeoutMs: input.timeoutMs };
  if (input.thread_id) {
    return mapped(
      await unipileV2Fetch<{ emails?: Rec[] }>(
        "GET",
        `${v2Path(input.account_id, "threads", input.thread_id)}${v2Query({ meta_only: input.meta_only })}`,
        undefined,
        options
      ),
      (t): Page<Rec> => ({ items: (t.emails ?? []).map((e) => adaptEmail(e, roleOf)), cursor: null })
    );
  }
  return mapped(
    await unipileV2Fetch<Rec>(
      "GET",
      `${v2Path(input.account_id, "emails")}${pageQuery(input, {
        meta_only: input.meta_only,
        after: input.after,
      })}`,
      undefined,
      options
    ),
    (page): Page<Rec> => adaptList(page, (e) => adaptEmail(e, roleOf))
  );
}

export async function v2GetEmail(accountId: string, emailId: string, options?: Call) {
  const roleOf = await v2EmailRoles(accountId);
  return mapped(
    await unipileV2Fetch<Rec>("GET", v2Path(accountId, "emails", emailId), undefined, options),
    (e) => adaptEmail(e, roleOf)
  );
}

/** v1 took a folder's name; v2 takes its id, and the list replaces the old one. */
async function folderIdsFor(accountId: string, emailId: string, wanted: string[]) {
  const known = await foldersOf(accountId);
  const ids: string[] = [];
  for (const want of wanted) {
    const w = want.toLowerCase();
    const hit = known.find(
      (f) => f.id === want || f.role?.toLowerCase() === w || f.name.toLowerCase() === w
    );
    if (hit) {
      ids.push(hit.id);
    } else if (w === "archive") {
      // Gmail has no archive folder: archived means out of the inbox.
      const email = await v2GetEmail(accountId, emailId);
      const inbox = new Set(known.filter((f) => f.role === "INBOX").map((f) => f.id));
      const current = (email.data as Rec | undefined)?.folders;
      if (Array.isArray(current)) ids.push(...current.map(String).filter((id) => !inbox.has(id)));
    } else {
      ids.push(want);
    }
  }
  return ids;
}

export async function v2UpdateEmail(
  accountId: string,
  emailId: string,
  patch: { unread?: boolean; folders?: string[]; categories?: string[] }
): Promise<UnipileResult<{ object?: string }>> {
  let res: UnipileResult<{ object?: string }> = { ok: true, status: 200, data: {} };
  if (patch.unread !== undefined) {
    res = await unipileV2Fetch("POST", v2Path(accountId, "emails", emailId, patch.unread ? "unread" : "read"));
    if (!res.ok) return res;
  }
  if (patch.folders || patch.categories) {
    const folderIds = patch.folders
      ? await folderIdsFor(accountId, emailId, patch.folders)
      : undefined;
    res = await unipileV2Fetch("POST", v2Path(accountId, "emails", emailId, "modify"), {
      ...(folderIds ? { folders_ids: folderIds } : {}),
      ...(patch.categories ? { specifics: { outlook: { categories: patch.categories } } } : {}),
    });
  }
  return res;
}

export async function v2TrashEmail(accountId: string, emailId: string) {
  return unipileV2Fetch<{ object?: string }>("DELETE", v2Path(accountId, "emails", emailId));
}

export async function v2EmailAttachment(input: {
  accountId: string;
  emailId: string;
  attachmentId: string;
  maxBytes?: number;
}) {
  return unipileV2FetchBinary(
    v2Path(input.accountId, "emails", input.emailId, "attachments", input.attachmentId),
    { timeoutMs: 25_000, maxBytes: input.maxBytes }
  );
}

/** In v2 `reply_to` sets the Reply-To header; threading is `reply_to_message_id`. */
export async function v2SendEmail(input: {
  account_id: string;
  to: Array<{ identifier: string; display_name?: string }>;
  subject?: string;
  body: string;
  reply_to?: string;
  from?: { identifier: string; display_name?: string };
  custom_headers?: Array<{ name: string; value: string }>;
  attachments?: NamedFile[];
}) {
  const person = (p: { identifier: string; display_name?: string }) => ({
    email: p.identifier,
    ...(p.display_name ? { display_name: p.display_name } : {}),
  });
  const files = await Promise.all((input.attachments ?? []).map(toAttachment));
  return mapped(
    await unipileV2Fetch<Rec>("POST", v2Path(input.account_id, "emails", "send"), {
      html: input.body,
      to: input.to.map(person),
      ...(input.subject ? { subject: input.subject } : {}),
      ...(input.reply_to ? { reply_to_message_id: input.reply_to } : {}),
      ...(input.from ? { from: person(input.from) } : {}),
      ...(input.custom_headers?.length ? { custom_headers: input.custom_headers } : {}),
      ...(files.length ? { attachments: files } : {}),
    }),
    // v2 has one id for an email, the same one its webhook will use.
    (e) => ({ object: "EmailSent", provider_id: asText(e.id) || null, tracking_id: asText(e.id) || undefined })
  );
}
