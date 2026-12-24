/**
 * Minimal Unipile HTTP client (LinkedIn outreach).
 * Auth: X-API-KEY from env. Base URL from UNIPILE_DSN.
 *
 * Two versions of Unipile run side by side. An account whose id starts `acc_`
 * lives on v2 and is sent there; every answer comes back in v1's shape, so
 * nothing outside this folder needs to know which version an account is on.
 */

import { namedFileFromBlob } from "@/lib/messaging/messageAttachments";
import * as v2 from "@/lib/unipile/v2/api";
import { newUnipileAccountsOnV2, v2HostedAuthLink } from "@/lib/unipile/v2/connect";
import { isUnipileV2AccountId, isUnipileV2Configured } from "@/lib/unipile/v2/http";

export type UnipileResult<T> = {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  raw?: unknown;
  /** v2 only: Unipile's own limiter says when to try again. */
  retryAfterSeconds?: number;
};

type UnipileList<T = Record<string, unknown>> = {
  object?: string;
  items?: T[];
  cursor?: string | null;
};

/** Dashboard copy-paste is often `api22.unipile.com:15238` with no scheme. */
export function getUnipileDsn(): string {
  const raw = (
    process.env.UNIPILE_DSN?.trim() ||
    process.env.UNIPILE_API_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function unipileConfig() {
  return {
    dsn: getUnipileDsn(),
    apiKey: process.env.UNIPILE_API_KEY?.trim() || "",
  };
}

export function isUnipileConfigured(): boolean {
  const { dsn, apiKey } = unipileConfig();
  return Boolean(dsn && apiKey);
}

/** HTTP 401 / `errors/invalid_credentials` on workspace calls = API key, not LinkedIn. */
export const UNIPILE_WORKSPACE_API_KEY_ERROR =
  "Connected accounts aren't working right now. Message Support and we'll sort it.";

export function isUnipileWorkspaceApiKeyError(
  result: UnipileResult<unknown>
): boolean {
  if (result.ok) return false;
  const raw = result.raw as { type?: string; v2_type?: string } | undefined;
  // v2 also answers 401 when one coach's LinkedIn has signed out.
  if (raw?.v2_type?.startsWith("provider/")) return false;
  const type = raw?.type ?? "";
  const blob = `${result.error ?? ""} ${type}`.toLowerCase();
  return (
    result.status === 401 ||
    type === "errors/invalid_credentials" ||
    blob.includes("invalid credentials")
  );
}

export function isUnipileAccountNotFound(
  result: UnipileResult<unknown>
): boolean {
  if (result.ok) return false;
  const type = (result.raw as { type?: string } | undefined)?.type ?? "";
  const blob = `${result.error ?? ""} ${type}`.toLowerCase();
  return (
    result.status === 404 &&
    (type === "errors/resource_not_found" || blob.includes("account not found"))
  );
}

/** The provider login lapsed (e.g. Gmail source in CREDENTIALS): coach must reconnect. */
export function isUnipileAccountDisconnected(
  result: UnipileResult<unknown>
): boolean {
  if (result.ok) return false;
  const type = (result.raw as { type?: string } | undefined)?.type ?? "";
  const blob = `${result.error ?? ""} ${type}`.toLowerCase();
  return (
    type === "errors/disconnected_account" ||
    blob.includes("disconnected from the provider")
  );
}

/** Provider or Unipile asked us to slow down. Stop and back off. */
export function isUnipileRateLimited(result: UnipileResult<unknown>): boolean {
  if (result.ok) return false;
  if (result.status === 429) return true;
  const type = (result.raw as { type?: string } | undefined)?.type ?? "";
  const blob = `${result.error ?? ""} ${type}`.toLowerCase();
  return /too[_ ]many[_ ]requests|rate[_ ]?limit|throttl/.test(blob);
}

export const UNIPILE_LINKEDIN_RECONNECT_ERROR =
  "LinkedIn was disconnected. Reconnect LinkedIn, then try again.";

export const UNIPILE_SALES_NAV_REJECTED_ERROR =
  "LinkedIn rejected this Sales Navigator search for import. Reconnect LinkedIn if you just paid or renewed Sales Nav, then try again. If it still fails, paste a fresh people-search URL from Sales Nav and retry.";

export function isUnipileProviderRejected(
  result: UnipileResult<unknown>
): boolean {
  if (result.ok) return false;
  const type = (result.raw as { type?: string } | undefined)?.type ?? "";
  const blob = `${result.error ?? ""} ${type}`.toLowerCase();
  return (
    type === "errors/malformed_request" ||
    blob.includes("rejected by the provider")
  );
}

export function unipileLinkedInAccountError(
  result: UnipileResult<unknown>
): string {
  if (isUnipileAccountNotFound(result)) {
    return UNIPILE_LINKEDIN_RECONNECT_ERROR;
  }
  if (isUnipileProviderRejected(result)) {
    return UNIPILE_SALES_NAV_REJECTED_ERROR;
  }
  return result.error || "LinkedIn search failed.";
}

export async function unipileFetch<T>(
  method: string,
  path: string,
  body?: unknown,
  options?: { timeoutMs?: number; maxBytes?: number }
): Promise<UnipileResult<T>> {
  const { dsn, apiKey } = unipileConfig();
  if (!dsn || !apiKey) {
    return { ok: false, status: 0, error: "Connected accounts aren't working right now. Message Support and we'll sort it." };
  }

  const url = `${dsn}${path.startsWith("/") ? path : `/${path}`}`;
  try {
    const res = await fetch(url, {
      method,
      headers: {
        "X-API-KEY": apiKey,
        Authorization: `Bearer ${apiKey}`,
        accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...(options?.timeoutMs
        ? { signal: AbortSignal.timeout(options.timeoutMs) }
        : {}),
    });
    const text = await res.text();
    if (
      typeof options?.maxBytes === "number" &&
      text.length > options.maxBytes
    ) {
      return {
        ok: false,
        status: res.status,
        error: "Unipile response was too large.",
      };
    }
    let raw: unknown = null;
    try {
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = text;
    }
    if (!res.ok) {
      const errObj = raw as { detail?: string; title?: string; type?: string } | null;
      const error =
        errObj?.detail ||
        errObj?.title ||
        errObj?.type ||
        (typeof text === "string" && text.slice(0, 200)) ||
        `Unipile HTTP ${res.status}`;
      return { ok: false, status: res.status, error, raw };
    }
    return { ok: true, status: res.status, data: raw as T, raw };
  } catch (err) {
    const timedOut =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      status: 0,
      error: timedOut
        ? "Unipile request timed out."
        : err instanceof Error
          ? err.message
          : "Unipile request failed.",
    };
  }
}

async function unipileFormFetch<T>(
  path: string,
  form: FormData
): Promise<UnipileResult<T>> {
  const { dsn, apiKey } = unipileConfig();
  if (!dsn || !apiKey) {
    return { ok: false, status: 0, error: "Connected accounts aren't working right now. Message Support and we'll sort it." };
  }
  const url = `${dsn}${path.startsWith("/") ? path : `/${path}`}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        Authorization: `Bearer ${apiKey}`,
        accept: "application/json",
      },
      body: form,
    });
    const text = await res.text();
    let raw: unknown = null;
    try {
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = text;
    }
    if (!res.ok) {
      const errObj = raw as { detail?: string; title?: string; type?: string } | null;
      const error =
        errObj?.detail ||
        errObj?.title ||
        errObj?.type ||
        (typeof text === "string" && text.slice(0, 200)) ||
        `Unipile HTTP ${res.status}`;
      return { ok: false, status: res.status, error, raw };
    }
    return { ok: true, status: res.status, data: raw as T, raw };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Unipile request failed.",
    };
  }
}

export type UnipileAccount = {
  id: string;
  type?: string;
  name?: string;
  connection_status?: string;
  sources?: Array<{ status?: string }>;
  [key: string]: unknown;
};

export async function listUnipileAccounts() {
  return unipileFetch<{ object?: string; items?: UnipileAccount[] }>(
    "GET",
    "/api/v1/accounts"
  );
}

export async function getUnipileAccount(accountId: string): Promise<UnipileResult<UnipileAccount>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2GetAccount(accountId);
  }
  return unipileFetch<UnipileAccount>(
    "GET",
    `/api/v1/accounts/${encodeURIComponent(accountId)}`
  );
}

export async function createHostedAuthLink(input: {
  type: "create" | "reconnect";
  apiUrl: string;
  expiresOn: string;
  providers?: string[] | string;
  name?: string;
  success_redirect_url?: string;
  failure_redirect_url?: string;
  notify_url?: string;
  reconnect_account?: string;
  bypass_success_screen?: boolean;
  google_scopes?: string;
  microsoft_scopes?: string;
  instagram?: { allow_methods: string[] };
}): Promise<UnipileResult<{ object: string; url: string }>> {
  // A WhatsApp's sign-in can't be copied across, so scanning again is how it moves
  // to v2: into the signed-out copy v2 already holds, as it won't take a second one.
  const movesWhatsApp =
    input.reconnect_account &&
    !isUnipileV2AccountId(input.reconnect_account) &&
    [input.providers ?? []].flat().join() === "WHATSAPP" &&
    newUnipileAccountsOnV2();
  if (movesWhatsApp) {
    const copy = await v2.v2CopyOf(input.reconnect_account!);
    return v2HostedAuthLink({ ...input, reconnect_account: copy ?? undefined });
  }
  if (
    input.reconnect_account
      ? isUnipileV2AccountId(input.reconnect_account)
      : newUnipileAccountsOnV2()
  ) {
    return v2HostedAuthLink(input);
  }
  const body: Record<string, unknown> = {
    type: input.type,
    api_url: input.apiUrl,
    expiresOn: input.expiresOn,
  };
  if (input.type === "create") {
    body.providers = input.providers ?? ["LINKEDIN"];
  }
  if (input.name) body.name = input.name;
  if (input.success_redirect_url)
    body.success_redirect_url = input.success_redirect_url;
  if (input.failure_redirect_url)
    body.failure_redirect_url = input.failure_redirect_url;
  if (input.notify_url) body.notify_url = input.notify_url;
  if (input.reconnect_account) body.reconnect_account = input.reconnect_account;
  if (input.bypass_success_screen != null)
    body.bypass_success_screen = input.bypass_success_screen;
  if (input.google_scopes) body.google_scopes = input.google_scopes;
  if (input.microsoft_scopes) body.microsoft_scopes = input.microsoft_scopes;
  if (input.instagram) body.instagram = input.instagram;

  return unipileFetch<{ object: string; url: string }>(
    "POST",
    "/api/v1/hosted/accounts/link",
    body
  );
}

export async function resolveUnipileUser(
  identifier: string,
  accountId: string,
  options?: { notify?: boolean }
): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(accountId)) {
    return options?.notify
      ? v2.v2VisitProfile(accountId, identifier)
      : v2.v2GetProfile(accountId, identifier);
  }
  const qs = new URLSearchParams({ account_id: accountId });
  if (options?.notify) qs.set("notify", "true");
  return unipileFetch<Record<string, unknown>>(
    "GET",
    `/api/v1/users/${encodeURIComponent(identifier)}?${qs.toString()}`
  );
}

export async function followUnipileUser(input: {
  account_id: string;
  identifier: string;
}): Promise<UnipileResult<{ object?: string; invitation_id?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2Follow(input.account_id, input.identifier);
  }
  return unipileFetch<{ object?: string; invitation_id?: string }>(
    "POST",
    "/api/v1/users/follow",
    {
      account_id: input.account_id,
      identifier: input.identifier,
    }
  );
}

export async function sendUnipileInvitation(input: {
  account_id: string;
  provider_id: string;
  message?: string;
}): Promise<UnipileResult<{ object: string; invitation_id: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2SendInvitation(input);
  }
  return unipileFetch<{ object: string; invitation_id: string }>(
    "POST",
    "/api/v1/users/invite",
    {
      account_id: input.account_id,
      provider_id: input.provider_id,
      ...(input.message ? { message: input.message.slice(0, 300) } : {}),
    }
  );
}

export async function startUnipileChat(input: {
  account_id: string;
  attendees_ids: string[];
  text: string;
  /** LinkedIn InMail / Open Profile (does not require a 1st-degree connection). */
  inmail?: boolean;
}): Promise<UnipileResult<{ object?: string; chat_id?: string; message_id?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2StartChat(input);
  }
  return unipileFetch<{ object?: string; chat_id?: string; message_id?: string }>(
    "POST",
    "/api/v1/chats",
    {
      account_id: input.account_id,
      attendees_ids: input.attendees_ids,
      text: input.text,
      ...(input.inmail ? { linkedin: { inmail: true } } : {}),
    }
  );
}

export async function sendUnipileChatMessage(input: {
  chat_id: string;
  text?: string;
  account_id?: string;
  attachments?: Array<{ blob: Blob; filename: string }>;
  voice_message?: { blob: Blob; filename: string };
  video_message?: { blob: Blob; filename: string };
}): Promise<UnipileResult<{ object?: string; message_id?: string }>> {
  if (input.account_id && isUnipileV2AccountId(input.account_id)) {
    return v2.v2SendMessage({ ...input, account_id: input.account_id });
  }
  const hasFiles =
    (input.attachments?.length ?? 0) > 0 ||
    Boolean(input.voice_message) ||
    Boolean(input.video_message);
  const text = (input.text ?? "").trim();

  // Multipart when attaching media; JSON is fine for text-only.
  if (!hasFiles) {
    return unipileFetch<{ object?: string; message_id?: string }>(
      "POST",
      `/api/v1/chats/${encodeURIComponent(input.chat_id)}/messages`,
      {
        text,
        ...(input.account_id ? { account_id: input.account_id } : {}),
      }
    );
  }

  const form = new FormData();
  if (text) form.append("text", text);
  if (input.account_id) form.append("account_id", input.account_id);
  for (const file of input.attachments ?? []) {
    form.append(
      "attachments",
      namedFileFromBlob(file.blob, file.filename),
      file.filename
    );
  }
  if (input.voice_message) {
    form.append(
      "voice_message",
      namedFileFromBlob(
        input.voice_message.blob,
        input.voice_message.filename
      ),
      input.voice_message.filename
    );
  }
  if (input.video_message) {
    form.append(
      "video_message",
      namedFileFromBlob(
        input.video_message.blob,
        input.video_message.filename
      ),
      input.video_message.filename
    );
  }
  return unipileFormFetch<{ object?: string; message_id?: string }>(
    `/api/v1/chats/${encodeURIComponent(input.chat_id)}/messages`,
    form
  );
}

export async function listUnipileChats(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
  /** ISO time: only chats with activity after this. */
  after?: string | null;
  timeoutMs?: number;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListChats({ ...input, limit: input.limit ?? 50 });
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 50),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  if (input.after) qs.set("after", input.after);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/chats?${qs.toString()}`,
    undefined,
    input.timeoutMs ? { timeoutMs: input.timeoutMs } : undefined
  );
}

export async function listUnipileAttendees(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList>> {
  // v2 has no such list: each chat already carries the people in it.
  if (isUnipileV2AccountId(input.account_id)) {
    return { ok: true, status: 200, data: { items: [], cursor: null } };
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 250),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>("GET", `/api/v1/chat_attendees?${qs.toString()}`);
}

export async function listUnipileChatAttendees(input: {
  account_id: string;
  chat_id: string;
  limit?: number;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListChatAttendees(input.account_id, input.chat_id);
  }
  const qs = new URLSearchParams({
    limit: String(input.limit ?? 20),
  });
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/chats/${encodeURIComponent(input.chat_id)}/attendees?${qs.toString()}`
  );
}

export async function listUnipileChatMessages(input: {
  account_id: string;
  chat_id: string;
  limit?: number;
  cursor?: string | null;
  timeoutMs?: number;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListMessages({ ...input, limit: input.limit ?? 50 });
  }
  const qs = new URLSearchParams({
    limit: String(input.limit ?? 50),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/chats/${encodeURIComponent(input.chat_id)}/messages?${qs.toString()}`,
    undefined,
    input.timeoutMs ? { timeoutMs: input.timeoutMs } : undefined
  );
}

export async function deleteUnipileAccount(accountId: string): Promise<UnipileResult<{ object?: string }>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2DeleteAccount(accountId);
  }
  return unipileFetch<{ object?: string }>(
    "DELETE",
    `/api/v1/accounts/${encodeURIComponent(accountId)}`
  );
}

export type UnipileSentInvitation = {
  object?: string;
  id: string;
  invited_user?: string | null;
  invited_user_id?: string | null;
  invited_user_public_id?: string | null;
  invited_user_description?: string | null;
  date?: string;
  parsed_datetime?: string | null;
  invitation_text?: string | null;
};

/**
 * Live Unipile rejects `limit` above 100 on GET /users/invite/sent
 * (`errors/invalid_parameters`, schema maximum 100). The published spec
 * still says 250; that value makes every pending-invite load fail.
 */
export const UNIPILE_SENT_INVITE_PAGE_MAX = 100;

export async function listSentInvitations(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
  timeoutMs?: number;
}): Promise<UnipileResult<UnipileList<UnipileSentInvitation>>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListSentInvitations(input);
  }
  const limit = Math.min(
    UNIPILE_SENT_INVITE_PAGE_MAX,
    Math.max(1, Math.floor(input.limit ?? 100))
  );
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(limit),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: UnipileSentInvitation[];
    cursor?: string | null;
  }>("GET", `/api/v1/users/invite/sent?${qs.toString()}`, undefined, {
    timeoutMs: input.timeoutMs ?? 12_000,
  });
}

export async function cancelSentInvitation(input: {
  account_id: string;
  invitation_id: string;
}): Promise<UnipileResult<{ object?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2CancelInvitation(input.account_id, input.invitation_id);
  }
  const qs = new URLSearchParams({ account_id: input.account_id });
  return unipileFetch<{ object?: string }>(
    "DELETE",
    `/api/v1/users/invite/sent/${encodeURIComponent(input.invitation_id)}?${qs.toString()}`
  );
}

/** Own profile of a connected account (LinkedIn provider id, public identifier). */
export async function getUnipileOwnProfile(accountId: string): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2GetProfile(accountId, "me");
  }
  const qs = new URLSearchParams({ account_id: accountId });
  return unipileFetch<Record<string, unknown>>("GET", `/api/v1/users/me?${qs.toString()}`);
}

/** Connection requests other people sent to this account and it has not answered. */
export async function listReceivedInvitations(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListReceivedInvitations(input);
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(Math.min(100, Math.max(1, Math.floor(input.limit ?? 100)))),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>("GET", `/api/v1/users/invite/received?${qs.toString()}`, undefined, {
    timeoutMs: 12_000,
  });
}

export type UnipileRelation = {
  object?: string;
  connection_urn?: string | null;
  /** Epoch ms when the connection was made. */
  created_at?: number | null;
  first_name?: string | null;
  last_name?: string | null;
  member_id?: string | null;
  member_urn?: string | null;
  headline?: string | null;
  public_identifier?: string | null;
  public_profile_url?: string | null;
  profile_picture_url?: string | null;
};

/** 1st-degree connections of the connected account, newest first. Read only. */
export async function listUnipileRelations(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList<UnipileRelation>>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListRelations(input);
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(Math.min(1000, Math.max(1, Math.floor(input.limit ?? 1000)))),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: UnipileRelation[];
    cursor?: string | null;
  }>("GET", `/api/v1/users/relations?${qs.toString()}`, undefined, {
    timeoutMs: 30_000,
  });
}

/** Publish a LinkedIn (or other) post via Unipile multipart API. */
export async function createUnipilePost(input: {
  account_id: string;
  text: string;
  attachments?: Array<{ blob: Blob; filename: string }>;
  external_link?: string | null;
  as_organization?: string | null;
  mentions?: Array<{ name: string; profile_id: string; is_company?: boolean }>;
  repost?: string | null;
}): Promise<UnipileResult<{ object?: string; post_id?: string | null }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2CreatePost(input);
  }
  const form = new FormData();
  form.append("account_id", input.account_id);
  form.append("text", input.text);
  if (input.external_link) form.append("external_link", input.external_link);
  if (input.as_organization)
    form.append("as_organization", input.as_organization);
  if (input.repost) form.append("repost", input.repost);
  if (input.mentions?.length) {
    form.append("mentions", JSON.stringify(input.mentions));
  }
  for (const file of input.attachments ?? []) {
    form.append("attachments", file.blob, file.filename);
  }
  return unipileFormFetch<{ object?: string; post_id?: string | null }>(
    "/api/v1/posts",
    form
  );
}

export async function getUnipilePost(postId: string, accountId: string): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2GetPost(accountId, postId);
  }
  const qs = new URLSearchParams({ account_id: accountId });
  return unipileFetch<Record<string, unknown>>(
    "GET",
    `/api/v1/posts/${encodeURIComponent(postId)}?${qs.toString()}`
  );
}

export async function listUnipilePostComments(input: {
  post_id: string;
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListPostActivity("comments", { ...input, limit: input.limit ?? 50 });
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 50),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/posts/${encodeURIComponent(input.post_id)}/comments?${qs.toString()}`
  );
}

export async function listUnipilePostReactions(input: {
  post_id: string;
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListPostActivity("reactions", { ...input, limit: input.limit ?? 50 });
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 50),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/posts/${encodeURIComponent(input.post_id)}/reactions?${qs.toString()}`
  );
}

export async function commentUnipilePost(input: {
  post_id: string;
  account_id: string;
  text: string;
}): Promise<UnipileResult<{ object?: string; comment_id?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2CommentPost(input.account_id, input.post_id, input.text);
  }
  return unipileFetch<{ object?: string; comment_id?: string }>(
    "POST",
    `/api/v1/posts/${encodeURIComponent(input.post_id)}/comments`,
    {
      account_id: input.account_id,
      text: input.text,
    }
  );
}

export async function reactUnipilePost(input: {
  account_id: string;
  post_id: string;
  reaction_type?: string;
}): Promise<UnipileResult<{ object?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ReactPost(input.account_id, input.post_id, input.reaction_type ?? "like");
  }
  return unipileFetch<{ object?: string }>("POST", "/api/v1/posts/reaction", {
    account_id: input.account_id,
    post_id: input.post_id,
    reaction_type: input.reaction_type ?? "like",
  });
}

/** v1 found a message by its id alone; v2 needs the account and chat it is in. */
export type UnipileMessageRef = {
  account_id: string;
  chat_id: string;
  message_id: string;
};

/** One chat message as Unipile holds it now, with its reactions. */
export async function getUnipileMessage(
  ref: UnipileMessageRef
): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(ref.account_id)) {
    return v2.v2GetMessage(ref);
  }
  return unipileFetch<Record<string, unknown>>(
    "GET",
    `/api/v1/messages/${encodeURIComponent(ref.message_id)}`
  );
}

/** React to a chat message (WhatsApp, LinkedIn…) with a native emoji; "" takes it off. */
export async function reactUnipileMessage(input: UnipileMessageRef & { reaction: string }): Promise<UnipileResult<{ object?: string; success?: boolean }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ReactMessage(input, input.reaction);
  }
  return unipileFetch<{ object?: string; success?: boolean }>(
    "POST",
    `/api/v1/messages/${encodeURIComponent(input.message_id)}/reaction`,
    { reaction: input.reaction }
  );
}

/** WhatsApp: may be refused (or quietly ignored) after ~15 minutes. */
export async function editUnipileMessage(input: UnipileMessageRef & { text: string }): Promise<UnipileResult<{ object?: string }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2EditMessage(input, input.text);
  }
  return unipileFetch<{ object?: string }>(
    "PATCH",
    `/api/v1/messages/${encodeURIComponent(input.message_id)}`,
    { text: input.text }
  );
}

/** Deletes for everyone (the only option Unipile has). */
export async function deleteUnipileMessage(
  ref: UnipileMessageRef
): Promise<UnipileResult<{ object?: string }>> {
  if (isUnipileV2AccountId(ref.account_id)) {
    return v2.v2DeleteMessage(ref);
  }
  return unipileFetch<{ object?: string }>(
    "DELETE",
    `/api/v1/messages/${encodeURIComponent(ref.message_id)}`
  );
}

export async function listUnipileWebhooks() {
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
  }>("GET", "/api/v1/webhooks?limit=100");
}

export async function createUnipileWebhook(body: Record<string, unknown>) {
  return unipileFetch<{ object?: string; webhook_id?: string }>(
    "POST",
    "/api/v1/webhooks",
    body
  );
}

export async function deleteUnipileWebhook(id: string) {
  return unipileFetch<{ object?: string }>(
    "DELETE",
    `/api/v1/webhooks/${encodeURIComponent(id)}`
  );
}

export async function listUnipileUserPosts(input: {
  identifier: string;
  account_id: string;
  limit?: number;
  cursor?: string | null;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListUserPosts({ ...input, limit: input.limit ?? 10 });
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 10),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/users/${encodeURIComponent(input.identifier)}/posts?${qs.toString()}`
  );
}

/**
 * Unipile LinkedIn search request. `url` overrides the entire JSON body, so a
 * follow-up page must send `cursor` without `url` or Unipile restarts at page 1.
 * Long Sales Nav cursors go in the body (query strings get truncated).
 */
export function unipileLinkedInSearchRequest(input: {
  account_id: string;
  cursor?: string | null;
  url?: string | null;
  limit?: number;
  extra?: Record<string, unknown>;
}): { path: string; body: Record<string, unknown> } {
  const qs = new URLSearchParams({ account_id: input.account_id });
  if (typeof input.limit === "number" && Number.isFinite(input.limit)) {
    qs.set("limit", String(Math.min(100, Math.max(1, Math.floor(input.limit)))));
  }
  const extra = { ...(input.extra ?? {}) };
  delete extra.account_id;
  delete extra.cursor;
  delete extra.url;
  delete extra.limit;
  delete extra.timeoutMs;
  const cursor = input.cursor?.trim() || "";
  const url = input.url?.trim() || "";
  const body: Record<string, unknown> = { ...extra };
  if (cursor) {
    body.cursor = cursor;
    // Short cursors also go on the query string (Unipile’s documented param).
    // Long URL-search cursors stay body-only so the query is not truncated.
    if (cursor.length <= 1500) {
      qs.set("cursor", cursor);
    }
  } else if (url) {
    body.url = url;
  }
  return {
    path: `/api/v1/linkedin/search?${qs.toString()}`,
    body,
  };
}

export async function linkedInSearch(input: {
  account_id: string;
  cursor?: string | null;
  url?: string;
  api?: string;
  category?: string;
  keywords?: string;
  limit?: number;
  timeoutMs?: number;
  [key: string]: unknown;
}): Promise<
  UnipileResult<
    UnipileList & {
      next_cursor?: string | null;
      paging?: {
        cursor?: string | null;
        start?: number | null;
        page_count?: number;
        total_count?: number | null;
      };
    }
  >
> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2LinkedInSearch(input);
  }
  const { account_id, cursor, limit, timeoutMs, url, ...rest } = input;
  const { path, body } = unipileLinkedInSearchRequest({
    account_id,
    cursor,
    url,
    limit,
    extra: rest,
  });
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
    next_cursor?: string | null;
    paging?: {
      cursor?: string | null;
      start?: number | null;
      page_count?: number;
      total_count?: number | null;
    };
  }>("POST", path, body, {
    timeoutMs: typeof timeoutMs === "number" ? timeoutMs : 45_000,
  });
}

/** Own-account SSI only. URL is fixed so callers cannot proxy arbitrary LinkedIn paths. */
const LINKEDIN_OWN_SSI_URL = "https://www.linkedin.com/sales-api/salesApiSsi";

export async function fetchOwnLinkedInSsi(unipileAccountId: string) {
  const accountId = unipileAccountId.trim();
  if (!accountId) {
    return {
      ok: false as const,
      status: 0,
      error: "Missing Unipile account id.",
    };
  }
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2LinkedInRaw(accountId, LINKEDIN_OWN_SSI_URL, {
      timeoutMs: 12_000,
      maxBytes: 200_000,
    });
  }
  return unipileFetch<{ object?: string; data?: unknown }>(
    "POST",
    "/api/v1/linkedin",
    {
      account_id: accountId,
      request_url: LINKEDIN_OWN_SSI_URL,
      force_api: true,
      method: "GET",
    },
    { timeoutMs: 12_000, maxBytes: 200_000 }
  );
}

export async function listUnipileEmails(input: {
  account_id: string;
  limit?: number;
  cursor?: string | null;
  meta_only?: boolean;
  thread_id?: string | null;
  /** ISO time: only emails dated after this. */
  after?: string | null;
  timeoutMs?: number;
}): Promise<UnipileResult<UnipileList>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2ListEmails({ ...input, limit: input.limit ?? 40 });
  }
  const qs = new URLSearchParams({
    account_id: input.account_id,
    limit: String(input.limit ?? 40),
  });
  if (input.cursor) qs.set("cursor", input.cursor);
  if (input.meta_only != null) qs.set("meta_only", String(input.meta_only));
  if (input.thread_id) qs.set("thread_id", input.thread_id);
  if (input.after) qs.set("after", input.after);
  return unipileFetch<{
    object?: string;
    items?: Array<Record<string, unknown>>;
    cursor?: string | null;
  }>(
    "GET",
    `/api/v1/emails?${qs.toString()}`,
    undefined,
    input.timeoutMs ? { timeoutMs: input.timeoutMs } : undefined
  );
}

/** Mark read and/or move folders (e.g. Archive) for a Gmail/Outlook message. */
export async function updateUnipileEmail(
  emailId: string,
  patch: {
    account_id?: string;
    unread?: boolean;
    folders?: string[];
    categories?: string[];
  }
): Promise<UnipileResult<{ object?: string }>> {
  if (patch.account_id && isUnipileV2AccountId(patch.account_id)) {
    return v2.v2UpdateEmail(patch.account_id, emailId, patch);
  }
  const qs = new URLSearchParams();
  if (patch.account_id) qs.set("account_id", patch.account_id);
  const path = qs.toString()
    ? `/api/v1/emails/${encodeURIComponent(emailId)}?${qs}`
    : `/api/v1/emails/${encodeURIComponent(emailId)}`;
  const body: Record<string, unknown> = {};
  if (patch.unread !== undefined) body.unread = patch.unread;
  if (patch.folders) body.folders = patch.folders;
  if (patch.categories) body.categories = patch.categories;
  return unipileFetch<{ object?: string }>("PUT", path, body);
}

/** Move an email to Trash (Unipile DELETE = trash, not permanent wipe). */
export async function deleteUnipileEmail(
  emailId: string,
  accountId?: string | null
): Promise<UnipileResult<{ object?: string }>> {
  if (accountId && isUnipileV2AccountId(accountId)) {
    return v2.v2TrashEmail(accountId, emailId);
  }
  const qs = new URLSearchParams();
  if (accountId) qs.set("account_id", accountId);
  const path = qs.toString()
    ? `/api/v1/emails/${encodeURIComponent(emailId)}?${qs}`
    : `/api/v1/emails/${encodeURIComponent(emailId)}`;
  return unipileFetch<{ object?: string }>("DELETE", path);
}

export type UnipileEmailAttachment = {
  id?: string;
  name?: string;
  mime?: string;
  size?: number;
  inline?: boolean;
  cid?: string;
};

export async function getUnipileEmail(
  emailId: string,
  accountId?: string | null,
  options?: { timeoutMs?: number }
): Promise<
  UnipileResult<{
    id?: string;
    thread_id?: string | null;
    provider_id?: string | null;
    subject?: string | null;
    body?: string | null;
    body_plain?: string | null;
    attachments?: UnipileEmailAttachment[];
    has_attachments?: boolean;
  }>
> {
  if (accountId && isUnipileV2AccountId(accountId)) {
    return v2.v2GetEmail(accountId, emailId, options);
  }
  const qs = new URLSearchParams();
  if (accountId) qs.set("account_id", accountId);
  const path = qs.toString()
    ? `/api/v1/emails/${encodeURIComponent(emailId)}?${qs}`
    : `/api/v1/emails/${encodeURIComponent(emailId)}`;
  return unipileFetch(
    "GET",
    path,
    undefined,
    options?.timeoutMs ? { timeoutMs: options.timeoutMs } : undefined
  );
}

async function unipileFetchBinary(
  path: string,
  options?: { timeoutMs?: number; maxBytes?: number }
): Promise<UnipileResult<{ bytes: Uint8Array; contentType: string | null }>> {
  const { dsn, apiKey } = unipileConfig();
  if (!dsn || !apiKey) {
    return { ok: false, status: 0, error: "Connected accounts aren't working right now. Message Support and we'll sort it." };
  }

  const url = `${dsn}${path.startsWith("/") ? path : `/${path}`}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "X-API-KEY": apiKey,
        Authorization: `Bearer ${apiKey}`,
        accept: "*/*",
      },
      ...(options?.timeoutMs
        ? { signal: AbortSignal.timeout(options.timeoutMs) }
        : {}),
    });
    const buf = new Uint8Array(await res.arrayBuffer());
    if (
      typeof options?.maxBytes === "number" &&
      buf.byteLength > options.maxBytes
    ) {
      return {
        ok: false,
        status: res.status,
        error: "Unipile response was too large.",
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `Unipile HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      status: res.status,
      data: {
        bytes: buf,
        contentType: res.headers.get("content-type"),
      },
    };
  } catch (err) {
    const timedOut =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      status: 0,
      error: timedOut
        ? "Unipile request timed out."
        : err instanceof Error
          ? err.message
          : "Unipile request failed.",
    };
  }
}

/** Download one email attachment from Unipile (raw bytes). */
export async function downloadUnipileEmailAttachment(input: {
  emailId: string;
  attachmentId: string;
  accountId?: string | null;
  maxBytes?: number;
}): Promise<UnipileResult<{ bytes: Uint8Array; contentType: string | null }>> {
  if (input.accountId && isUnipileV2AccountId(input.accountId)) {
    return v2.v2EmailAttachment({ ...input, accountId: input.accountId });
  }
  const qs = new URLSearchParams();
  if (input.accountId) qs.set("account_id", input.accountId);
  const path = `/api/v1/emails/${encodeURIComponent(input.emailId)}/attachments/${encodeURIComponent(input.attachmentId)}${
    qs.toString() ? `?${qs}` : ""
  }`;
  return unipileFetchBinary(path, {
    timeoutMs: 25_000,
    maxBytes: input.maxBytes,
  });
}

/** Download one chat message attachment (WhatsApp photo, voice note, file). */
export async function downloadUnipileMessageAttachment(
  input: UnipileMessageRef & { attachmentId: string; maxBytes?: number }
): Promise<UnipileResult<{ bytes: Uint8Array; contentType: string | null }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2MessageAttachment(input, input.attachmentId, input.maxBytes);
  }
  const path = `/api/v1/messages/${encodeURIComponent(input.message_id)}/attachments/${encodeURIComponent(input.attachmentId)}`;
  return unipileFetchBinary(path, {
    timeoutMs: 25_000,
    maxBytes: input.maxBytes,
  });
}

export async function sendUnipileEmail(input: {
  account_id: string;
  to: Array<{ identifier: string; display_name?: string }>;
  subject?: string;
  body: string;
  /** Unipile or provider id of the parent email (threads the reply). */
  reply_to?: string;
  from?: { identifier: string; display_name?: string };
  custom_headers?: Array<{ name: string; value: string }>;
  attachments?: Array<{ blob: Blob; filename: string }>;
}): Promise<UnipileResult<{ object?: string; tracking_id?: string; provider_id?: string | null }>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2SendEmail(input);
  }
  const form = new FormData();
  form.append("account_id", input.account_id);
  form.append("body", input.body);
  form.append("to", JSON.stringify(input.to));
  if (input.subject) form.append("subject", input.subject);
  if (input.reply_to) form.append("reply_to", input.reply_to);
  if (input.from) form.append("from", JSON.stringify(input.from));
  if (input.custom_headers?.length) {
    form.append("custom_headers", JSON.stringify(input.custom_headers));
  }
  for (const file of input.attachments ?? []) {
    form.append("attachments", file.blob, file.filename);
  }
  return unipileFormFetch<{
    object?: string;
    tracking_id?: string;
    provider_id?: string | null;
  }>("/api/v1/emails", form);
}

/** One chat, whichever provider it is on. */
export async function getUnipileChat(
  accountId: string,
  chatId: string
): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2GetChat(accountId, chatId);
  }
  return unipileFetch<Record<string, unknown>>(
    "GET",
    `/api/v1/chats/${encodeURIComponent(chatId)}`
  );
}

/** The one-to-one chat already open with this person, or null when there is none. */
export async function findUnipileChatWithUser(input: {
  account_id: string;
  provider_id: string;
}): Promise<UnipileResult<string | null>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2FindChatWithUser(input.account_id, input.provider_id);
  }
  const res = await unipileFetch<UnipileList>(
    "GET",
    `/api/v1/chat_attendees/${encodeURIComponent(input.provider_id)}/chats?account_id=${encodeURIComponent(input.account_id)}&limit=10`
  );
  if (!res.ok) {
    if (res.status === 404) return { ok: true, status: 200, data: null };
    return { ok: false, status: res.status, error: res.error, raw: res.raw };
  }
  const oneToOne = (res.data?.items ?? []).find((c) => Number(c.type) === 0 && c.id);
  return { ok: true, status: res.status, data: oneToOne ? String(oneToOne.id) : null };
}

/** A LinkedIn company page. */
export async function getUnipileCompany(input: {
  account_id: string;
  company_id: string;
  timeoutMs?: number;
}): Promise<UnipileResult<Record<string, unknown>>> {
  if (isUnipileV2AccountId(input.account_id)) {
    return v2.v2GetCompany(input.account_id, input.company_id, input.timeoutMs);
  }
  const qs = new URLSearchParams({ account_id: input.account_id });
  return unipileFetch<Record<string, unknown>>(
    "GET",
    `/api/v1/linkedin/company/${encodeURIComponent(input.company_id)}?${qs.toString()}`,
    undefined,
    { timeoutMs: input.timeoutMs }
  );
}

/** The people searches saved on this account's Sales Navigator. */
export async function listSavedPeopleSearches(
  accountId: string,
  timeoutMs?: number
): Promise<UnipileResult<{ items?: Array<{ id?: string | number; title?: string | null }> }>> {
  if (isUnipileV2AccountId(accountId)) {
    return v2.v2SavedPeopleSearches(accountId, timeoutMs);
  }
  return unipileFetch(
    "GET",
    `/api/v1/linkedin/search/parameters?account_id=${encodeURIComponent(accountId)}&type=SAVED_SEARCHES&limit=100`,
    undefined,
    { timeoutMs }
  );
}
