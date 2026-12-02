/**
 * Days off: dates with no LinkedIn sending (campaign sender settings) or no
 * bookable times (calendar settings).
 *
 * "MM-DD" repeats every year; "YYYY-MM-DD" is one date only.
 */

/** Christmas Eve, Christmas Day, New Year's Eve, New Year's Day. */
export const DEFAULT_DAYS_OFF: string[] = ["12-24", "12-25", "12-31", "01-01"];

const YEARLY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ONE_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isYearlyDayOff(value: string): boolean {
  return YEARLY_RE.test(value);
}

/** Clean list, sorted by month and day. Not an array → the defaults. */
export function parseDaysOff(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_DAYS_OFF];
  const out = new Set<string>();
  for (const raw of value) {
    const v = String(raw ?? "").trim();
    if (YEARLY_RE.test(v) || ONE_DATE_RE.test(v)) out.add(v);
  }
  return [...out].sort((a, b) => {
    const ka = a.length === 5 ? a : a.slice(5);
    const kb = b.length === 5 ? b : b.slice(5);
    return ka === kb ? a.localeCompare(b) : ka.localeCompare(kb);
  });
}

/** True when the local date `ymd` (YYYY-MM-DD) is a day off. */
export function isDayOff(ymd: string, daysOff: string[] | null | undefined): boolean {
  if (!daysOff?.length) return false;
  return daysOff.includes(ymd) || daysOff.includes(ymd.slice(5));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "24 Dec" for yearly, "3 Mar 2027" for one date. */
export function dayOffLabel(value: string): string {
  const parts = value.split("-").map(Number);
  if (parts.length === 2) return `${parts[1]} ${MONTHS[parts[0] - 1]}`;
  return `${parts[2]} ${MONTHS[parts[1] - 1]} ${parts[0]}`;
}
