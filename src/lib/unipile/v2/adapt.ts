/**
 * Turns Unipile v2 answers into the v1 shapes the app already reads, so
 * callers don't change. Each result keeps the v2 fields and adds the v1 names.
 * Pure functions only: no network, no database.
 */

import { v2OurId } from "@/lib/unipile/v2/http";

type Rec = Record<string, unknown>;

const rec = (v: unknown): Rec =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {};
const list = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(rec) : []);
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

/** v2 lists are `{ data, next_cursor }`; the app reads `{ items, cursor }`. */
export function adaptList<T>(
  page: unknown,
  each: (item: Rec) => T
): { items: T[]; cursor: string | null; total_count?: number } {
  const p = rec(page);
  return {
    items: list(p.data).map(each),
    cursor: str(p.next_cursor) ?? null,
    ...(typeof p.total_count === "number" ? { total_count: p.total_count } : {}),
  };
}

/** Instagram gives people a second id for messages. v1 used that one on chats, and it is the one to send to. */
const chatPersonId = (user: Rec) =>
  str(rec(user.specifics).messaging_identifier) ?? str(user.id);

/** Person on a chat, as v1's chat attendee. */
export function adaptAttendee(user: unknown, provider?: unknown, isSelf = false): Rec {
  const u = rec(user);
  const specifics = rec(u.specifics);
  return {
    id: u.id,
    provider_id: chatPersonId(u),
    name: str(u.display_name),
    picture_url: str(u.public_picture_url),
    profile_url: str(u.profile_url),
    public_identifier: str(u.public_identifier),
    is_self: isSelf ? 1 : 0,
    specifics: {
      ...specifics,
      provider: str(provider)?.toUpperCase(),
      occupation: str(u.description),
      phone_number: str(specifics.phone_number),
    },
  };
}

/** v1 numbers chat types: 0 one-to-one, 1 group, 2 channel. */
function chatType(chat: Rec): 0 | 1 | 2 {
  if (chat.type === "group" || chat.is_group === true) return 1;
  if (chat.type === "channel" || chat.is_channel === true) return 2;
  return 0;
}

export function adaptChat(raw: unknown, accountId: string): Rec {
  const c = rec(raw);
  const type = chatType(c);
  const user = rec(c.user);
  return {
    ...c,
    id: v2OurId(accountId, c.id),
    type,
    provider_id: c.id,
    account_type: str(c.provider)?.toUpperCase(),
    timestamp: c.last_message_timestamp ?? null,
    attendee_provider_id: type === 0 ? (chatPersonId(user) ?? str(c.user_id)) : undefined,
    attendee_public_identifier: type === 0 ? str(user.public_identifier) : undefined,
    attendees: chatAttendees(c),
  };
}

/** Everyone but the coach. One-to-one chats carry the person; groups a participant list. */
export function chatAttendees(raw: unknown): Rec[] {
  const c = rec(raw);
  if (str(rec(c.user).id)) return [adaptAttendee(c.user, c.provider)];
  return list(c.participants).map((p) =>
    adaptAttendee(p.user, c.provider, p.is_self === true)
  );
}

/** v2 event type for a reaction. v1 used 1 and 2, which mean something else in v2. */
const V2_REACTION_EVENT = 8;

/**
 * v2 renumbered message events: 1 is now "chat renamed" (v1: a reaction). A
 * reaction becomes v1's 1; the rest move out of the way so none reads as one.
 */
export function adaptEventType(raw: unknown): number | null {
  if (typeof raw !== "number") return null;
  return raw === V2_REACTION_EVENT ? 1 : 100 + raw;
}

export function adaptMessage(raw: unknown, accountId: string): Rec {
  const m = rec(raw);
  const event = rec(m.event_metadata);
  const isReaction = m.event_type === V2_REACTION_EVENT;
  return {
    ...m,
    id: v2OurId(accountId, m.id),
    chat_id: v2OurId(accountId, m.chat_id),
    text: str(m.text) ?? "",
    message_id: v2OurId(accountId, m.id),
    provider_id: m.id,
    hidden: m.is_hidden === true,
    seen: m.is_seen === true,
    deleted: m.is_deleted === true,
    edited: m.is_edited === true,
    delivered: m.is_delivered === true,
    event_type: adaptEventType(m.event_type),
    parent: isReaction ? v2OurId(accountId, event.message_id) : undefined,
    reactions: list(m.reactions_counter).map((r) => ({ value: r.reaction })),
    attachments: list(m.attachments).map(adaptMessageAttachment),
  };
}

function adaptMessageAttachment(a: Rec): Rec {
  return {
    ...a,
    file_name: str(a.filename),
    unavailable: a.is_unavailable === true,
  };
}

const person = (p: Rec) => ({
  identifier: str(p.email) ?? "",
  display_name: str(p.display_name),
});

/** v1 told us sent or received; v2 only names folders, so the folder's role decides. */
export function emailRole(
  folders: unknown,
  roleOf: (folderId: string) => string | undefined
): string | undefined {
  const roles = (Array.isArray(folders) ? folders : [])
    .map((id) => roleOf(String(id))?.toLowerCase())
    .filter(Boolean);
  return roles.find((r) => r === "sent") ?? roles.find((r) => r === "inbox") ?? roles[0];
}

export function adaptEmail(
  raw: unknown,
  roleOf: (folderId: string) => string | undefined
): Rec {
  const e = rec(raw);
  const header = (name: string) =>
    str(list(e.headers).find((h) => String(h.name).toLowerCase() === name)?.value);
  const inReplyTo = header("in-reply-to");
  return {
    ...e,
    provider_id: e.id,
    role: emailRole(e.folders, roleOf),
    from_attendee: list(e.from).map(person)[0],
    to_attendees: list(e.to).map(person),
    cc_attendees: list(e.cc).map(person),
    bcc_attendees: list(e.bcc).map(person),
    reply_to_attendees: list(e.reply_to).map(person),
    in_reply_to: inReplyTo ? { message_id: inReplyTo } : undefined,
    has_attachments: list(e.attachments).length > 0,
    attachments: list(e.attachments).map((a) => ({
      ...a,
      name: str(a.filename),
      mime: str(a.mimetype),
      size: a.file_size,
      inline: a.is_inline === true,
      cid: str(a.content_id),
    })),
  };
}

export function adaptSentInvitation(raw: unknown): Rec & { id: string } {
  const r = rec(raw);
  const user = rec(r.user);
  return {
    ...r,
    id: String(r.id ?? ""),
    invited_user: str(user.display_name) ?? null,
    invited_user_id: str(user.id) ?? null,
    invited_user_public_id: str(user.public_identifier) ?? null,
    invited_user_description: str(user.description) ?? null,
    invitation_text: str(r.message) ?? null,
    date: str(r.created_at),
    parsed_datetime: str(r.created_at) ?? null,
  };
}

export function adaptReceivedInvitation(raw: unknown): Rec {
  const r = rec(raw);
  const user = rec(r.user);
  return {
    ...r,
    invitation_text: str(r.message) ?? null,
    date: str(r.created_at),
    parsed_datetime: str(r.created_at) ?? null,
    inviter: {
      inviter_name: str(user.display_name),
      inviter_id: str(user.id),
      inviter_public_identifier: str(user.public_identifier),
      inviter_description: str(user.description),
      inviter_profile_picture_url: str(user.public_picture_url),
    },
  };
}

/** v1 gave the connection time in epoch ms. */
export function adaptRelation(raw: unknown): Rec {
  const r = rec(raw);
  const user = rec(r.user);
  const names = splitName(user);
  const at = Date.parse(str(r.created_at) ?? "");
  return {
    ...names,
    created_at: Number.isFinite(at) ? at : null,
    member_id: str(user.id) ?? str(r.id) ?? null,
    headline: str(user.description) ?? null,
    public_identifier: str(user.public_identifier) ?? null,
    public_profile_url: str(user.profile_url) ?? null,
    profile_picture_url: str(user.public_picture_url) ?? null,
  };
}

/** v2 may give only a display name. */
export function splitName(user: Rec): { first_name: string | null; last_name: string | null } {
  const words = (str(user.display_name) ?? "").split(/\s+/).filter(Boolean);
  return {
    first_name: str(user.first_name) ?? words[0] ?? null,
    last_name: str(user.last_name) ?? (words.slice(1).join(" ") || null),
  };
}

/**
 * v2 account → v1 account. `partial` means one product needs a new sign-in: only
 * LinkedIn itself (classic) stops us sending, not Sales Navigator on its own.
 */
export function adaptAccount(raw: unknown): Rec & { id: string } {
  const a = rec(raw);
  const products = rec(rec(a.metadata).products_connection_status);
  const provider = str(a.provider) ?? "";
  const salesNav = products.sales_navigator === "running";
  return {
    ...a,
    id: String(a.id ?? ""),
    type: provider === "facebook" ? "MESSENGER" : provider.toUpperCase(),
    sources: [{ status: accountStatus(a.status, products.classic) }],
    connection_params: {
      im: {
        id: str(a.user_id),
        username: str(a.name),
        premiumFeatures: salesNav ? ["sales_navigator"] : [],
      },
    },
  };
}

function accountStatus(status: unknown, classic: unknown): "OK" | "CREDENTIALS" | "ERROR" {
  const s = status === "partial" || status === "degraded" ? (classic ?? "running") : status;
  if (s === "disconnected") return "CREDENTIALS";
  if (s === "errored") return "ERROR";
  return "OK";
}

/** Dates come as MM/DD/YYYY. */
function monthsSince(started: unknown, now: number): number | null {
  const m = str(started)?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const from = Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
  const months = Math.floor((now - from) / (365.25 * 86_400_000 / 12));
  return months >= 0 ? months : null;
}

const tenure = (months: number | null) =>
  months == null ? undefined : { years: Math.floor(months / 12), months: months % 12 };

function adaptJob(job: Rec, sameCompanyMonths: number | null, now: number): Rec {
  const company = rec(job.company);
  return {
    role: str(job.job_title),
    position: str(job.job_title),
    company: str(company.name),
    company_id: str(company.id),
    company_url: str(company.profile_url),
    industry: company.industries,
    employee_count_range: company.headcount_range,
    location: str(job.location),
    description: str(job.description),
    start: str(job.started_on),
    end: str(job.ended_on),
    current: !str(job.ended_on),
    tenure_at_role: tenure(monthsSince(job.started_on, now)),
    tenure_at_company: tenure(sameCompanyMonths),
  };
}

/** Time at a company counts from the earliest role listed there. */
function adaptJobs(raw: unknown, now: number): Rec[] {
  const jobs = list(raw);
  const key = (j: Rec) => str(rec(j.company).id) ?? str(rec(j.company).name);
  return jobs.map((job) => {
    const months = jobs
      .filter((j) => key(j) && key(j) === key(job))
      .map((j) => monthsSince(j.started_on, now))
      .filter((m): m is number => m != null);
    return adaptJob(job, months.length ? Math.max(...months) : null, now);
  });
}

export function adaptProfile(raw: unknown, now = Date.now()): Rec {
  const p = rec(raw);
  const s = rec(p.specifics);
  const request = rec(s.relation_request);
  return {
    ...p,
    ...splitName(p),
    provider_id: p.id,
    provider_messaging_id: str(s.messaging_identifier),
    name: str(p.display_name),
    headline: str(p.description),
    summary: str(p.bio),
    public_profile_url: str(p.profile_url),
    profile_picture_url: str(p.public_picture_url),
    profile_picture_url_large: str(p.public_picture_url_large),
    contact_info: { emails: p.emails, phones: p.phone_numbers },
    follower_count: p.followers_count,
    connections_count: p.relations_count,
    member_id: s.member_id,
    network_distance: s.network_distance,
    is_open_profile: s.is_open_profile,
    can_send_inmail: s.can_send_inmail,
    is_premium: p.is_premium ?? s.is_premium,
    invitation: str(s.relation_request_status)
      ? { type: str(request.type)?.toUpperCase(), status: s.relation_request_status }
      : undefined,
    work_experience: adaptJobs(s.experience, now),
  };
}

export function adaptSearchPerson(raw: unknown, now = Date.now()): Rec {
  const p = rec(raw);
  const jobs = adaptJobs(p.work_experience, now);
  return {
    ...p,
    name: str(p.display_name),
    public_profile_url: str(p.profile_url),
    profile_picture_url: str(p.public_picture_url),
    profile_picture_url_large: str(p.public_picture_url_large),
    connections_count: p.relations_count,
    premium: p.is_premium,
    verified: p.is_verified,
    current_positions: jobs.filter((j) => j.current),
  };
}

export function adaptCompany(raw: unknown): Rec {
  const c = rec(raw);
  const insights = rec(c.insights);
  return {
    ...c,
    employee_count: insights.headcount,
    employee_count_range: insights.headcount_range,
    foundation_date: c.establishment_year ? String(c.establishment_year) : undefined,
    logo: str(c.public_picture_url),
  };
}

const adaptAuthor = (raw: unknown): Rec => {
  const u = rec(raw);
  return {
    ...u,
    name: str(u.display_name),
    headline: str(u.description),
    profile_picture_url: str(u.public_picture_url),
  };
};

/**
 * v2 wraps a LinkedIn post's id up (`["activity:123"]` in base64). We hold posts by
 * LinkedIn's own number and `urn:li:activity:123`, so unwrap it coming in and
 * wrap it again going out.
 */
export function linkedInPostUrn(id: unknown): string | undefined {
  const inside = Buffer.from(str(id) ?? "", "base64").toString("utf8").match(/^\["(\w+:\d+)"\]$/);
  return inside ? `urn:li:${inside[1]}` : undefined;
}

export function wrapLinkedInPostId(id: string): string {
  const inside = id.match(/^urn:li:(\w+:\d+)$/)?.[1] ?? (/^\d+$/.test(id) ? `activity:${id}` : null);
  return inside ? Buffer.from(`["${inside}"]`).toString("base64") : id;
}

export function adaptPost(raw: unknown): Rec {
  const p = rec(raw);
  const urn = linkedInPostUrn(p.id);
  return {
    ...p,
    id: urn?.split(":").pop() ?? p.id,
    social_id: urn ?? p.id,
    parsed_datetime: p.created_at,
    article: rec(p.specifics).article,
    author: adaptAuthor(p.author),
    repost_content: str(rec(p.quoted_post).id) ? adaptPost(p.quoted_post) : undefined,
    reaction_counter: list(p.reactions_counter).reduce((n, r) => n + (Number(r.count) || 0), 0),
    comment_counter: Number(p.comments_counter) || 0,
    repost_counter: Number(p.reposts_counter) || 0,
    impressions_counter: Number(rec(p.analytics).impressions_counter) || 0,
  };
}

/** v1 gave a comment's author as a name, with the person beside it. */
export function adaptComment(raw: unknown): Rec {
  const c = rec(raw);
  const author = adaptAuthor(c.author);
  return { ...c, author: author.name, author_name: author.name, author_details: author };
}

export function adaptReaction(raw: unknown): Rec {
  const r = rec(raw);
  return {
    ...r,
    author: adaptAuthor(r.sender),
    reaction_type: String(r.value ?? "").replace(/^[a-z]+_/, ""),
  };
}
