/** PostgREST errors are plain objects (`message`, `details`, `hint`, `code`), not always `instanceof Error`. */
export function isSupabaseAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  if (error && typeof error === "object") {
    const name = (error as { name?: unknown }).name;
    if (name === "AbortError") return true;
  }
  const msg = supabaseErrorMessage(error).toLowerCase();
  return msg.includes("aborterror") || msg.includes("signal is aborted");
}

/** PostgREST errors are plain objects (`message`, `details`, `hint`, `code`), not always `instanceof Error`. */
export function supabaseErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const o = error as Record<string, unknown>;
    const lines: string[] = [];
    if (typeof o.message === "string" && o.message.length > 0) {
      lines.push(o.message);
    }
    if (typeof o.details === "string" && o.details.length > 0) {
      lines.push(`Details: ${o.details}`);
    }
    if (typeof o.hint === "string" && o.hint.length > 0) {
      lines.push(`Hint: ${o.hint}`);
    }
    if (typeof o.code === "string" && o.code.length > 0) {
      lines.push(`Code: ${o.code}`);
    }
    if (lines.length > 0) {
      return lines.join("\n");
    }
    try {
      return JSON.stringify(o);
    } catch {
      /* ignore */
    }
  }
  const s = String(error);
  return s === "[object Object]" ? "Unknown error (empty message)." : s;
}

/**
 * Plain words for a community error, for coaches. The raw database error goes
 * to the browser console for us (it names the missing table or migration).
 */
export function communityErrorText(errorMessage: string, fallback: string): string {
  if (errorMessage) console.error("community:", errorMessage);
  const m = errorMessage.toLowerCase();
  if (
    m.includes("jwt") ||
    (m.includes("token") && m.includes("expired")) ||
    m.includes("not authorized")
  ) {
    return "Try signing out and signing in again, then refresh this page.";
  }
  if (
    m.includes("does not exist") ||
    m.includes("schema cache") ||
    m.includes("undefined_table") ||
    m.includes("infinite recursion") ||
    m.includes("non-volatile function") ||
    m.includes("row-level security") ||
    m.includes("rls") ||
    m.includes("policy") ||
    m.includes("permission denied")
  ) {
    return `${fallback} Message Support and we'll sort it.`;
  }
  return fallback;
}
