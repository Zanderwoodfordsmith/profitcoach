/**
 * v2 refusals in v1's words. The sender, the inbox and the account checks decide
 * what to do from v1's error type or wording, so v2's are turned into those here
 * and nowhere else. The original type is kept as `v2_type`.
 */

export type V2Error = { type?: string; title?: string; detail?: string };

export type V1StyleError = { error: string; type: string | undefined };

const V1_TYPES: Record<string, string> = {
  "api/resource_not_found": "errors/resource_not_found",
  "provider/invalid_authorization": "errors/disconnected_account",
  "provider/invalid_credentials": "errors/disconnected_account",
  "provider/insufficient_permissions": "errors/insufficient_privileges",
  "provider/invalid_parameters": "errors/malformed_request",
};

export function v1StyleError(status: number, raw: V2Error | null, text = ""): V1StyleError {
  const v2 = raw?.type ?? "";
  const detail =
    raw?.detail || raw?.title || v2 || text.slice(0, 200) || `Unipile HTTP ${status}`;
  const type = V1_TYPES[v2] ?? raw?.type;

  // LinkedIn's own cap on the whole account: the sender holds and tries later.
  if (v2 === "provider/usage_limit_reached") {
    return { type: "errors/limit_exceeded", error: `Usage limit set by the provider. ${detail}` };
  }
  if (status === 429) return { type, error: `Too many requests. ${detail}` };
  // The note is too long for everyone on the list, so the campaign stops.
  if (/maximum number of characters/i.test(detail)) {
    return { type, error: `The connection note exceeds the character limit. ${detail}` };
  }
  return { type, error: detail };
}
