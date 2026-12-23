import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";

/** POST with a body, GET without. Throws the API's own error message. */
export async function findLeadsApi<T>(path: string, body?: unknown): Promise<T> {
  const headers = await getCoachAuthHeaders();
  if (!headers) throw new Error("Sign in again to search.");
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || "Something went wrong. Try again.");
  return json;
}

export const formatNumber = (n: number) => n.toLocaleString("en-GB");

export function resetDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  });
}

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40";

/** "https://www.acme.co.uk/" → "acme.co.uk" for display. */
export function shortWebsite(url: string | null): string | null {
  if (!url) return null;
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
}

/** A line above the results; `link` adds "Open Contacts". */
export type Notice = { tone: "ok" | "warn"; text: string; link?: boolean };
