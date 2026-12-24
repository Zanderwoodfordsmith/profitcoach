/** Unipile v2 calendars with v1's answers. Only `unipile/calendars.ts` imports this. */

import type { UnipileCalendar, UnipileCalendarEvent } from "@/lib/unipile/calendars";
import type { UnipileResult } from "@/lib/unipile/client";
import { unipileV2Fetch, v2Path, v2Query } from "@/lib/unipile/v2/http";

type Page<T> = { data?: T[]; next_cursor?: string | null };
type Moment = { date_time: string; time_zone: string };

/** A signed-out Google or Outlook is worded for calendars, as v1 did. */
function calendarError<T>(res: UnipileResult<unknown>): UnipileResult<T> {
  const raw = res.raw as { type?: string } | undefined;
  return {
    ...res,
    data: undefined,
    raw:
      raw?.type === "errors/disconnected_account"
        ? { ...raw, type: "errors/disconnected_feature" }
        : res.raw,
  };
}

/** Pages after the first take only the cursor. */
const pageQuery = (filters: Parameters<typeof v2Query>[0], cursor?: string) =>
  v2Query(cursor ? { cursor, limit: filters.limit } : filters);

export async function v2CalendarsPage(accountId: string, limit: number, cursor?: string) {
  const res = await unipileV2Fetch<Page<UnipileCalendar>>(
    "GET",
    `${v2Path(accountId, "calendars")}${pageQuery({ limit }, cursor)}`
  );
  return res.ok ? res : calendarError<Page<UnipileCalendar>>(res);
}

export async function v2CalendarEventsPage(
  input: {
    accountId: string;
    calendarId: string;
    start: string;
    end: string;
    busy?: boolean;
    expandRecurring?: boolean;
  },
  limit: number,
  cursor?: string
) {
  const res = await unipileV2Fetch<Page<UnipileCalendarEvent>>(
    "GET",
    `${v2Path(input.accountId, "calendars", input.calendarId, "events")}${pageQuery(
      {
        start: input.start,
        end: input.end,
        is_cancelled: false,
        busy: input.busy || undefined,
        expand_recurring: input.expandRecurring !== false || undefined,
        limit,
      },
      cursor
    )}`
  );
  return res.ok ? res : calendarError<Page<UnipileCalendarEvent>>(res);
}

const moment = (m: Moment) => ({
  type: "datetime",
  date_time: m.date_time,
  timezone: m.time_zone,
});

export async function v2CreateCalendarEvent(
  accountId: string,
  calendarId: string,
  event: Record<string, unknown> & { start: Moment; end: Moment; notify?: boolean }
): Promise<UnipileResult<{ object?: string; event_id: string }>> {
  // v2 has no "guests can change this" setting, so it isn't sent.
  const { guests_can_modify: _dropped, start, end, notify, ...rest } = event;
  const res = await unipileV2Fetch<{ id?: string }>(
    "POST",
    v2Path(accountId, "calendars", calendarId, "events"),
    { ...rest, start: moment(start), end: moment(end), notify: notify === false ? "none" : "all" }
  );
  if (!res.ok) return calendarError(res);
  return { ...res, data: { object: "CalendarEventCreated", event_id: res.data?.id ?? "" } };
}

const eventPath = (e: { accountId: string; calendarId: string; eventId: string }) =>
  v2Path(e.accountId, "calendars", e.calendarId, "events", e.eventId);

type EventRef = Parameters<typeof eventPath>[0];

export async function v2DeleteCalendarEvent(ref: EventRef) {
  return unipileV2Fetch<unknown>("DELETE", eventPath(ref));
}

export async function v2GetCalendarEvent(ref: EventRef) {
  return unipileV2Fetch<UnipileCalendarEvent>("GET", eventPath(ref));
}

export async function v2PatchCalendarEvent(
  ref: EventRef,
  patch: Record<string, unknown> & { notify?: unknown }
) {
  const { notify, ...rest } = patch;
  return unipileV2Fetch<UnipileCalendarEvent>("PATCH", eventPath(ref), {
    ...rest,
    ...(notify === undefined ? {} : { notify: notify ? "all" : "none" }),
  });
}
