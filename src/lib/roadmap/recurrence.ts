/**
 * Repeating jobs (11 Dec), Stryv's way: one job that comes round on set days,
 * ticked once per day (table roadmap_job_ticks). Dates are "YYYY-MM-DD".
 */
export const RECURRENCE_FREQS = ["daily", "weekdays", "weekly", "monthly"] as const;
export type RecurrenceFreq = (typeof RECURRENCE_FREQS)[number];

/** weekly: the weekdays it comes round (0 = Sunday). monthly: the same day of the month as `from`. */
export type JobRecurrence = { freq: RecurrenceFreq; days?: number[]; from?: string };

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function cleanRecurrence(v: unknown): JobRecurrence | null | undefined {
  if (v === null) return null;
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  if (!(RECURRENCE_FREQS as readonly unknown[]).includes(r.freq)) return undefined;
  const out: JobRecurrence = { freq: r.freq as RecurrenceFreq };
  if (Array.isArray(r.days)) {
    const days = [...new Set(r.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (days.length) out.days = days;
  }
  if (typeof r.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.from)) out.from = r.from;
  if (out.freq === "weekly" && !out.days?.length) return undefined;
  return out;
}

function parts(iso: string): { y: number; m: number; d: number; dow: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** Whether a repeating job comes round on this day. */
export function repeatsOn(rec: JobRecurrence | null | undefined, iso: string): boolean {
  if (!rec) return false;
  if (rec.from && iso < rec.from) return false;
  const { d, dow } = parts(iso);
  switch (rec.freq) {
    case "daily":
      return true;
    case "weekdays":
      return dow >= 1 && dow <= 5;
    case "weekly":
      return (rec.days ?? []).includes(dow);
    case "monthly": {
      const want = rec.from ? parts(rec.from).d : 1;
      const { y, m } = parts(iso);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return d === Math.min(want, last);
    }
  }
}

/** "Every day", "Weekdays", "Every Mon, Thu", "Monthly on the 3rd". */
export function recurrenceLabel(rec: JobRecurrence | null | undefined): string | null {
  if (!rec) return null;
  if (rec.freq === "daily") return "Every day";
  if (rec.freq === "weekdays") return "Weekdays";
  if (rec.freq === "weekly") return `Every ${(rec.days ?? []).map((d) => WEEKDAY_SHORT[d]).join(", ")}`;
  const day = rec.from ? parts(rec.from).d : 1;
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  return `Monthly on the ${day}${suffix}`;
}
