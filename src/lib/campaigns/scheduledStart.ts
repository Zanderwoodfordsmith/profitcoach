/**
 * Scheduled campaign start: the default time and how it reads on the pill.
 * Times are in the campaign's own time zone (UK unless set), the zone its
 * sends follow, whoever is setting it and wherever they are.
 */

export const DEFAULT_CAMPAIGN_TZ = "Europe/London";

function parts(at: Date, timeZone: string) {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(at)) {
    out[p.type] = p.value;
  }
  return out;
}

/** A date as a datetime-local input value, on the zone's clock. */
export function toDateTimeLocal(at: Date, timeZone = DEFAULT_CAMPAIGN_TZ): string {
  const p = parts(at, timeZone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** A datetime-local value ("2026-12-21T08:00") read on the zone's clock. */
export function fromDateTimeLocal(value: string, timeZone = DEFAULT_CAMPAIGN_TZ): Date {
  const [d, t] = value.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = (t ?? "0:0").split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, da, h, mi);
  // How far the zone is from UTC at that moment; twice, for a clock change in between.
  const offsetAt = (ms: number) => {
    const p = parts(new Date(ms), timeZone);
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms;
  };
  let at = wall - offsetAt(wall);
  at = wall - offsetAt(at);
  return new Date(at);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 8am on Monday of next week, on the zone's clock. */
export function nextMondayAt8(timeZone = DEFAULT_CAMPAIGN_TZ, from = new Date()): Date {
  const p = parts(from, timeZone);
  const day = WEEKDAYS.indexOf(p.weekday);
  const monday = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + ((8 - day) % 7 || 7)));
  return fromDateTimeLocal(`${monday.toISOString().slice(0, 10)}T08:00`, timeZone);
}

/** "Mon 21 Dec, 8am" (or "8:30am"), on the zone's clock. */
export function scheduledStartLabel(iso: string, timeZone = DEFAULT_CAMPAIGN_TZ): string {
  const at = new Date(iso);
  const day = at.toLocaleDateString("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  const p = parts(at, timeZone);
  const h = +p.hour;
  const m = +p.minute;
  const time = `${h % 12 || 12}${m ? `:${p.minute}` : ""}${h < 12 ? "am" : "pm"}`;
  return `${day}, ${time}`;
}

/** "UK time", or the zone's city for anywhere else. */
export function timeZoneName(timeZone = DEFAULT_CAMPAIGN_TZ): string {
  if (timeZone === DEFAULT_CAMPAIGN_TZ) return "UK time";
  return `${timeZone.split("/").pop()?.replace(/_/g, " ")} time`;
}
