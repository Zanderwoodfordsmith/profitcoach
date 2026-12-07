/**
 * "Replied" date filter, kept as one string so it saves with a tab:
 * "all", "7d", "30d", or "from..to" with YYYY-MM-DD dates (either end may be
 * blank while the coach is still choosing).
 */
export type ReplyDateFilter = string;

const RANGE = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeReplyDateFilter(value: unknown): ReplyDateFilter {
  if (value === "7d" || value === "30d") return value;
  return typeof value === "string" && RANGE.test(value) ? value : "all";
}

export function replyDateRange(filter: ReplyDateFilter): { from: string; to: string } | null {
  const match = RANGE.exec(filter);
  return match ? { from: match[1] ?? "", to: match[2] ?? "" } : null;
}

/** Dates are whole days in the coach's own time zone, both ends included. */
export function matchesReplyDate(
  repliedAt: string | null | undefined,
  filter: ReplyDateFilter,
  now = Date.now()
): boolean {
  const range = replyDateRange(filter);
  if (filter !== "7d" && filter !== "30d" && !range?.from && !range?.to) return true;
  const at = repliedAt ? Date.parse(repliedAt) : NaN;
  if (Number.isNaN(at)) return false;
  if (!range) return at >= now - (filter === "7d" ? 7 : 30) * DAY_MS;
  if (range.from && at < new Date(`${range.from}T00:00:00`).getTime()) return false;
  if (range.to && at > new Date(`${range.to}T23:59:59.999`).getTime()) return false;
  return true;
}
