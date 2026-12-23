/**
 * Find Leads credits (Zander, 20 Dec 2026): each coach gets 5,000 credits a
 * week and 10,000 a month. An email found costs 1, a phone found costs 15.
 * Searching and lookups that find nothing are free.
 * Safe for the browser: no server imports.
 */

export const COACH_WEEKLY_CREDITS = 5_000;
export const COACH_MONTHLY_CREDITS = 10_000;
export const EMAIL_CREDITS = 1;
export const PHONE_CREDITS = 15;

/** BCA's A-Leads plan, and where we stop to keep a little back. */
export const BCA_MONTHLY_CREDITS = 300_000;
export const BCA_CREDIT_STOP = 295_000;

/** A-Leads allows 600 calls an hour and 6,000 a day on our key; stay under. */
export const ALEADS_CALLS_PER_HOUR = 580;
export const ALEADS_CALLS_PER_DAY = 5_900;

export type FindLeadsUsage = {
  week: { used: number; limit: number; resetsAt: string };
  month: { used: number; limit: number; resetsAt: string };
  /** Credits the coach can still spend now (the smaller of week and month). */
  left: number;
  /** Admins only: BCA's A-Leads credits this month. */
  bca?: { used: number; limit: number };
};

const LONDON = "Europe/London";

function londonParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LONDON,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: get("weekday"),
  };
}

/** Midnight in London on that calendar day, as a real instant. */
function londonMidnight(year: number, month: number, day: number): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day));
  const offset = new Intl.DateTimeFormat("en-GB", {
    timeZone: LONDON,
    timeZoneName: "shortOffset",
  })
    .formatToParts(utcGuess)
    .find((p) => p.type === "timeZoneName")?.value;
  const hours = Number(offset?.match(/GMT([+-]\d+)/)?.[1] ?? 0);
  return new Date(utcGuess.getTime() - hours * 3_600_000);
}

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

/** Weeks start Monday, months on the 1st, both at midnight UK time. */
export function allowanceWindows(now = new Date()) {
  const p = londonParts(now);
  const back = WEEKDAY_INDEX[p.weekday] ?? 0;
  const mondayUtc = new Date(Date.UTC(p.year, p.month - 1, p.day - back));
  const weekStart = londonMidnight(
    mondayUtc.getUTCFullYear(),
    mondayUtc.getUTCMonth() + 1,
    mondayUtc.getUTCDate()
  );
  const nextMondayUtc = new Date(mondayUtc.getTime() + 7 * 86_400_000);
  const weekEnd = londonMidnight(
    nextMondayUtc.getUTCFullYear(),
    nextMondayUtc.getUTCMonth() + 1,
    nextMondayUtc.getUTCDate()
  );
  const monthStart = londonMidnight(p.year, p.month, 1);
  const monthEnd =
    p.month === 12 ? londonMidnight(p.year + 1, 1, 1) : londonMidnight(p.year, p.month + 1, 1);
  return { weekStart, weekEnd, monthStart, monthEnd };
}
