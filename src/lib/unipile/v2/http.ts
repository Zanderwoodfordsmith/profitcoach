/**
 * Unipile v2 HTTP layer. One fixed host (no DSN), its own key, JSON bodies only.
 * An account lives on v2 when its id is a v2 id (`acc_...`): the id alone picks
 * the version, so a switched account can never be called on v1 by mistake.
 */

import type { UnipileResult } from "@/lib/unipile/client";
import { v1StyleError, type V2Error } from "@/lib/unipile/v2/errors";

export const UNIPILE_V2_BASE = "https://api.unipile.com/v2";

const NOT_WORKING =
  "Connected accounts aren't working right now. Message Support and we'll sort it.";

export function isUnipileV2AccountId(accountId: string | null | undefined): boolean {
  return Boolean(accountId?.trim().startsWith("acc_"));
}

function v2Key(): string {
  return process.env.UNIPILE_V2_API_KEY?.trim() || "";
}

export function isUnipileV2Configured(): boolean {
  return Boolean(v2Key());
}

/**
 * v2 gives a chat and its messages the same ids for everyone in them, so two
 * coaches writing to each other would clash. Ours have the account in front.
 */
export function v2OurId(accountId: string, id: unknown): string | undefined {
  return typeof id === "string" && id.trim() ? `${accountId}:${id.trim()}` : undefined;
}

/** `/{account}/a/b` with every part encoded, and our own ids back to v2's. */
export function v2Path(accountId: string, ...parts: string[]): string {
  const own = parts.map((p) => (p.startsWith(`${accountId}:`) ? p.slice(accountId.length + 1) : p));
  return `/${[accountId, ...own].map(encodeURIComponent).join("/")}`;
}

/** Drops empty values, so callers can pass optional filters straight through. */
export function v2Query(
  params: Record<string, string | number | boolean | null | undefined>
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    qs.set(key, String(value));
  }
  const text = qs.toString();
  return text ? `?${text}` : "";
}

/** Seconds from `retry-after`. Only Unipile's own limiter gives a time we can trust. */
export function v2RetryAfterSeconds(
  type: string | undefined,
  header: string | null
): number | undefined {
  if (type !== "api/too_many_requests") return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

type V2Options = { timeoutMs?: number; maxBytes?: number };

async function v2Request(
  method: string,
  path: string,
  accept: string,
  body: unknown,
  options?: V2Options
): Promise<{ res: Response } | { failed: UnipileResult<never> }> {
  const apiKey = v2Key();
  if (!apiKey) return { failed: { ok: false, status: 0, error: NOT_WORKING } };
  const call = () =>
    fetch(`${UNIPILE_V2_BASE}${path}`, {
      method,
      headers: {
        "X-API-KEY": apiKey,
        accept,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...(options?.timeoutMs ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
    });
  try {
    let res = await call();
    if (await refusedBriefly(res)) res = await call();
    return { res };
  } catch (err) {
    const timedOut =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      failed: {
        ok: false,
        status: 0,
        error: timedOut
          ? "Unipile request timed out."
          : err instanceof Error
            ? err.message
            : "Unipile request failed.",
      },
    };
  }
}

function v2Failure(res: Response, text: string): UnipileResult<never> {
  let raw: unknown = text;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    /* keep the text */
  }
  const err = raw && typeof raw === "object" ? (raw as V2Error) : null;
  const { error, type } = v1StyleError(res.status, err, text);
  return {
    ok: false,
    status: res.status,
    error,
    raw: err ? { ...err, type, v2_type: err.type } : raw,
    retryAfterSeconds: v2RetryAfterSeconds(err?.type, res.headers.get("retry-after")),
  };
}

/**
 * Unipile's own limiter turned the call away before it reached LinkedIn, and says
 * when to come back. A short wait is worth sitting out once; a long one is not.
 */
const SHORT_WAIT_SECONDS = 5;

async function refusedBriefly(res: Response): Promise<boolean> {
  if (res.status !== 429) return false;
  const err = (await res
    .clone()
    .json()
    .catch(() => null)) as V2Error | null;
  const wait = v2RetryAfterSeconds(err?.type, res.headers.get("retry-after"));
  if (!wait || wait > SHORT_WAIT_SECONDS) return false;
  await new Promise((done) => setTimeout(done, wait * 1000));
  return true;
}

export async function unipileV2Fetch<T>(
  method: string,
  path: string,
  body?: unknown,
  options?: V2Options
): Promise<UnipileResult<T>> {
  const sent = await v2Request(method, path, "application/json", body, options);
  if ("failed" in sent) return sent.failed;
  try {
    const text = await sent.res.text();
    if (!sent.res.ok) return v2Failure(sent.res, text);
    if (options?.maxBytes && text.length > options.maxBytes) {
      return { ok: false, status: sent.res.status, error: "Unipile response was too large." };
    }
    const raw = text ? (JSON.parse(text) as T) : (null as T);
    return { ok: true, status: sent.res.status, data: raw, raw };
  } catch (err) {
    return {
      ok: false,
      status: sent.res.status,
      error: err instanceof Error ? err.message : "Unipile request failed.",
    };
  }
}

/** Files: attachments come back as raw bytes, not JSON. */
export async function unipileV2FetchBinary(
  path: string,
  options?: V2Options
): Promise<UnipileResult<{ bytes: Uint8Array; contentType: string | null }>> {
  const sent = await v2Request("GET", path, "*/*", undefined, options);
  if ("failed" in sent) return sent.failed;
  try {
    if (!sent.res.ok) return v2Failure(sent.res, await sent.res.text());
    const bytes = new Uint8Array(await sent.res.arrayBuffer());
    if (options?.maxBytes && bytes.byteLength > options.maxBytes) {
      return { ok: false, status: sent.res.status, error: "Unipile response was too large." };
    }
    return {
      ok: true,
      status: sent.res.status,
      data: { bytes, contentType: sent.res.headers.get("content-type") },
    };
  } catch (err) {
    return {
      ok: false,
      status: sent.res.status,
      error: err instanceof Error ? err.message : "Unipile request failed.",
    };
  }
}
