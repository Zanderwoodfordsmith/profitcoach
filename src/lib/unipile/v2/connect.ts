/**
 * Connecting an account on Unipile v2. v1 told our server who had connected;
 * v2 sends the person's own browser back to us instead, so who they are and
 * where to send them next travels with them, signed.
 */

import { createHmac, timingSafeEqual } from "crypto";
import type { UnipileResult } from "@/lib/unipile/client";
import { isUnipileV2Configured, unipileV2Fetch } from "@/lib/unipile/v2/http";

export type ConnectState = {
  /** Who is connecting: a coach id, or one of BCA's own platform names. */
  name: string;
  ok: string;
  failed: string;
  /** When the link stops working, in ms. */
  until: number;
};

/** The person can still be on Unipile's page when the link itself runs out. */
const GRACE_MS = 60 * 60 * 1000;

function signature(payload: string): string {
  const key = process.env.UNIPILE_V2_API_KEY?.trim();
  if (!key) throw new Error("UNIPILE_V2_API_KEY is not set.");
  return createHmac("sha256", key).update(`connect.${payload}`).digest("base64url");
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signConnectState(state: ConnectState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

/** Null when it was changed on the way, made by someone else, or is too old. */
export function readConnectState(raw: string | null | undefined, now = Date.now()): ConnectState | null {
  const [payload, sig] = (raw ?? "").split(".");
  if (!payload || !sig || !sameText(sig, signature(payload))) return null;
  try {
    const state = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ConnectState;
    return state.name && now < state.until + GRACE_MS ? state : null;
  } catch {
    return null;
  }
}

/** New connections stay on v1 until this is set, whatever else is switched. */
export function newUnipileAccountsOnV2(): boolean {
  return isUnipileV2Configured() && process.env.UNIPILE_NEW_ACCOUNTS?.trim().toLowerCase() === "v2";
}

const V2_PROVIDERS: Record<string, string> = { MESSENGER: "facebook" };

export async function v2HostedAuthLink(input: {
  expiresOn: string;
  providers?: string[] | string;
  name?: string;
  success_redirect_url?: string;
  failure_redirect_url?: string;
  notify_url?: string;
  reconnect_account?: string;
  google_scopes?: string;
  microsoft_scopes?: string;
  instagram?: { allow_methods: string[] };
}): Promise<UnipileResult<{ object: string; url: string }>> {
  if (!input.name || !input.notify_url) {
    return { ok: false, status: 0, error: "This connect link is missing who it is for." };
  }
  const providers = [input.providers ?? ["LINKEDIN"]]
    .flat()
    .map((p) => V2_PROVIDERS[p] ?? p.toLowerCase());
  const scopes = (list: string) => ({ oauth_scope: list.split(",") });
  const config = {
    ...(input.google_scopes ? { google: scopes(input.google_scopes) } : {}),
    ...(input.microsoft_scopes ? { outlook: scopes(input.microsoft_scopes) } : {}),
    ...(input.instagram ? { instagram: input.instagram } : {}),
    ...(providers.includes("facebook")
      ? { facebook: { surface: "messenger", products: ["messaging"] } }
      : {}),
  };
  const state = signConnectState({
    name: input.name,
    ok: input.success_redirect_url ?? "",
    failed: input.failure_redirect_url ?? "",
    until: Date.parse(input.expiresOn),
  });
  const res = await unipileV2Fetch<{ link?: string }>("POST", "/auth/link", {
    expires_on: input.expiresOn,
    redirect_uri: new URL("/api/unipile/v2/connected", input.notify_url).toString(),
    state,
    // One or the other: v2 refuses a link that names both.
    ...(input.reconnect_account ? { account_id: input.reconnect_account } : { providers }),
    ...(Object.keys(config).length ? { config } : {}),
  });
  if (!res.ok) return res as unknown as UnipileResult<never>;
  return { ...res, data: { object: "HostedAuthUrl", url: res.data?.link ?? "" } };
}
