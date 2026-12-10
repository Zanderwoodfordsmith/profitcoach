import type { RosterClientRow } from "@/lib/clientRoster/load";

/**
 * Client calls for the Clients dashboard (job 87): what's coming, when each
 * client is next seen, and what's missing. Pure, so the page and the tests share it.
 */

export type ClientCall = {
  id: string;
  contactId: string;
  startsAt: string;
  endsAt: string | null;
  /** planned: typed in here, so it can be moved. booked: a booking page. calendar: the coach's own Google or Outlook. */
  source: "planned" | "booked" | "calendar";
  hasNotes: boolean;
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const DEFAULT_LENGTH = 60 * MINUTE;

function plain(text: string): string {
  return ` ${text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

type CalendarEvent = {
  id?: string;
  title?: string;
  starts_at: string;
  ends_at: string;
  all_day?: boolean;
  attendee_emails?: string[];
};

/**
 * Calendar events that are calls with a client: the client is a guest, or their
 * full name is in the title. First names and business names match too much.
 */
export function matchCalendarEvents(
  events: CalendarEvent[],
  clients: { id: string; full_name: string; email: string | null }[],
  coachName: string | null
): ClientCall[] {
  const coach = plain(coachName ?? "");
  const people = clients.map((client) => {
    const name = plain(client.full_name);
    return {
      id: client.id,
      email: client.email?.trim().toLowerCase() || null,
      // One word is too loose, and some coaches add themselves as a client.
      name: name.trim().includes(" ") && name !== coach ? name : null,
    };
  });
  const calls: ClientCall[] = [];
  for (const event of events) {
    if (event.all_day) continue;
    const title = plain(event.title ?? "");
    const guests = new Set((event.attendee_emails ?? []).map((email) => email.trim().toLowerCase()));
    for (const person of people) {
      const invited = person.email !== null && guests.has(person.email);
      const named = person.name !== null && title.includes(person.name);
      if (!invited && !named) continue;
      calls.push({
        id: `${event.id ?? event.starts_at}:${person.id}`,
        contactId: person.id,
        startsAt: event.starts_at,
        endsAt: event.ends_at,
        source: "calendar",
        hasNotes: false,
      });
    }
  }
  return calls;
}

/** Everything in time order, without a calendar copy of a call we already have. */
export function mergeCalls(saved: ClientCall[], calendar: ClientCall[]): ClientCall[] {
  const extra = calendar.filter(
    (call) =>
      !saved.some(
        (own) => own.contactId === call.contactId && Math.abs(Date.parse(own.startsAt) - Date.parse(call.startsAt)) < 30 * MINUTE
      )
  );
  return [...saved, ...extra].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function callEnd(call: Pick<ClientCall, "startsAt" | "endsAt">): number {
  return call.endsAt ? Date.parse(call.endsAt) : Date.parse(call.startsAt) + DEFAULT_LENGTH;
}

/** One client's next call (one going on now counts) and the last one before it. */
export function callTimes(calls: ClientCall[], contactId: string, now: Date): { next: ClientCall | null; last: ClientCall | null } {
  let next: ClientCall | null = null;
  let last: ClientCall | null = null;
  for (const call of calls) {
    if (call.contactId !== contactId) continue;
    if (callEnd(call) > now.getTime()) {
      if (!next || Date.parse(call.startsAt) < Date.parse(next.startsAt)) next = call;
    } else if (!last || Date.parse(call.startsAt) > Date.parse(last.startsAt)) last = call;
  }
  return { next, last };
}

/**
 * When to suggest the next call: the same day and time as last time, as far apart
 * as the last two were (two weeks if there's only one). New clients get 10am on
 * the next working day.
 */
export function suggestCallTime(calls: ClientCall[], contactId: string, now: Date): Date {
  const starts = calls
    .filter((call) => call.contactId === contactId)
    .map((call) => new Date(call.startsAt))
    .sort((a, b) => a.getTime() - b.getTime());
  const latest = starts.at(-1);
  if (!latest) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 10);
    while (day.getDay() === 0 || day.getDay() === 6) day.setDate(day.getDate() + 1);
    return day;
  }
  const before = starts.at(-2);
  const weeks = before ? Math.min(4, Math.max(1, Math.round((latest.getTime() - before.getTime()) / (7 * DAY)))) : 2;
  const suggested = new Date(latest);
  do suggested.setDate(suggested.getDate() + weeks * 7);
  while (suggested <= now);
  return suggested;
}

export function weekStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

export const CLIENT_GAPS = [
  ["notes", "Call to write up"],
  ["call", "No call planned"],
  ["plan", "No 90-day plan"],
  ["score", "BOSS Score due"],
  ["price", "No price yet"],
] as const;

export type ClientGap = (typeof CLIENT_GAPS)[number][0];

/** What's missing for one client, so a coach sees who needs them. */
export function clientGaps(
  client: Pick<RosterClientRow, "boss_score" | "boss_score_premium" | "last_assessed_at" | "client_fee_amount" | "plan">,
  times: { next: ClientCall | null; last: ClientCall | null },
  now: Date
): ClientGap[] {
  const gaps: ClientGap[] = [];
  const { next, last } = times;
  // Calls that only live in the coach's calendar have nowhere to put notes.
  if (last && last.source !== "calendar" && !last.hasNotes && now.getTime() - Date.parse(last.startsAt) < 14 * DAY) gaps.push("notes");
  if (!next) gaps.push("call");
  if (!client.plan) gaps.push("plan");
  const scored = client.boss_score_premium ?? client.boss_score;
  if (scored == null || (client.last_assessed_at && now.getTime() - Date.parse(client.last_assessed_at) > 90 * DAY)) gaps.push("score");
  if (client.client_fee_amount == null) gaps.push("price");
  return gaps;
}
