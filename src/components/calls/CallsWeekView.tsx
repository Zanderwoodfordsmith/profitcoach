"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DateTime } from "luxon";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { CallRow } from "@/lib/callRow";
import { CallsCalendarKey } from "@/components/calls/CallsCalendarKey";
import { ConnectGateIcon, ConnectNudge } from "@/components/ui/ConnectGate";
import { callMatchesSearch } from "@/lib/calls/callSearch";
import {
  blockedSlotCalendarClass,
  callStatusCalendarClass,
  formatCompactTime,
  getCallDisplayName,
} from "@/lib/callStatusUi";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import type {
  CalendarBusyBlock,
  CalendarViewType,
} from "@/lib/calls/calendarView";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";

type CalendarRange = "day" | "week" | "month";

type Props = {
  calls: CallRow[];
  timezone: string;
  selectedCalendarNames: Set<string> | null;
  selectedCoachIds: Set<string> | null;
  viewType: CalendarViewType;
  search?: string;
  settingsHref?: string;
  onSelectCall?: (row: CallRow) => void;
};

const GRID_START_HOUR = 7;
const GRID_HOURS = 14;
const HOUR_PX = 64;
const MONTH_VISIBLE = 3;

function startOfWeekMonday(dt: DateTime): DateTime {
  const weekday = dt.weekday;
  return dt.startOf("day").minus({ days: weekday - 1 });
}

/** First and last moment shown for a range (same bounds the grid uses). */
function rangeBoundsIso(cursor: DateTime, range: CalendarRange): [string, string] {
  let first = cursor;
  let last = cursor;
  if (range === "week") {
    first = startOfWeekMonday(cursor);
    last = first.plus({ days: 6 });
  } else if (range === "month") {
    first = startOfWeekMonday(cursor.startOf("month"));
    last = first.plus({ days: 41 });
  }
  return [
    first.startOf("day").toUTC().toISO() ?? "",
    last.endOf("day").toUTC().toISO() ?? "",
  ];
}

type BusyLoad = {
  blocks: CalendarBusyBlock[];
  connected: boolean;
  error: string | null;
};

// Calendar events already loaded, kept for the session so going back to a
// week (or back to Calls) shows them at once. Refreshed quietly after a minute.
const BUSY_FRESH_MS = 60_000;
const busyCache = new Map<
  string,
  { at: number; data?: BusyLoad; pending?: Promise<BusyLoad | null> }
>();

function busyKey(coachId: string | null | undefined, from: string, to: string) {
  return `${coachId ?? "self"}|${from}|${to}`;
}

function loadBusy(
  coachId: string | null | undefined,
  from: string,
  to: string
): Promise<BusyLoad | null> {
  const key = busyKey(coachId, from, to);
  const entry = busyCache.get(key);
  if (entry?.pending) return entry.pending;
  const pending = (async (): Promise<BusyLoad | null> => {
    const headers = await getCoachAuthHeaders(coachId ?? null);
    if (!headers) return { blocks: [], connected: false, error: null };
    const res = await fetch(
      `/api/coach/calendar-busy?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers }
    ).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as {
      intervals?: CalendarBusyBlock[];
      connected?: boolean;
      calendar_error?: string | null;
      error?: string;
    };
    if (!res?.ok) {
      return {
        blocks: [],
        connected: true,
        error: body?.error || "Could not load calendar events.",
      };
    }
    const data: BusyLoad = {
      blocks: Array.isArray(body.intervals) ? body.intervals : [],
      connected: body.connected !== false,
      error: body.calendar_error?.trim() || null,
    };
    busyCache.set(key, { at: Date.now(), data });
    return data;
  })().finally(() => {
    const now = busyCache.get(key);
    if (now?.pending === pending) busyCache.set(key, { at: now.at, data: now.data });
  });
  busyCache.set(key, { at: entry?.at ?? 0, data: entry?.data, pending });
  return pending;
}

function filterCalls(
  calls: CallRow[],
  selectedCalendarNames: Set<string> | null,
  selectedCoachIds: Set<string> | null
): CallRow[] {
  return calls.filter((c) => {
    if (selectedCalendarNames && selectedCalendarNames.size > 0) {
      const name = c.calendar_name ?? c.title ?? "";
      if (!selectedCalendarNames.has(name)) return false;
    }
    if (selectedCoachIds && selectedCoachIds.size > 0) {
      if (!c.coach_id || !selectedCoachIds.has(c.coach_id)) return false;
    }
    return true;
  });
}

function groupByDay(
  calls: CallRow[],
  timezone: string,
  keys: string[]
): Map<string, CallRow[]> {
  const byDay = new Map<string, CallRow[]>();
  for (const key of keys) byDay.set(key, []);
  for (const call of calls) {
    if (!call.start_time) continue;
    const key = DateTime.fromISO(call.start_time, { zone: timezone }).toISODate();
    if (!key || !byDay.has(key)) continue;
    byDay.get(key)!.push(call);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  }
  return byDay;
}

export function formatEventCardTimeRange(start: DateTime, end: DateTime): string {
  const sameMeridiem = start.toFormat("a") === end.toFormat("a");
  const clock = (dt: DateTime, omitMeridiem: boolean) => {
    const meridiem = dt.toFormat("a").toLowerCase();
    const hour12 = dt.hour % 12 || 12;
    const core =
      dt.minute === 0
        ? String(hour12)
        : `${hour12}:${String(dt.minute).padStart(2, "0")}`;
    return omitMeridiem ? core : `${core}${meridiem}`;
  };
  return `${clock(start, sameMeridiem)} – ${clock(end, false)}`;
}

/** Shorter events are too small for two lines: title only, like Google. */
const TITLE_ONLY_UNDER_MINUTES = 45;

export function EventCardCopy({
  title,
  timeRange,
  titleOnly = false,
}: {
  title: string;
  timeRange: string;
  titleOnly?: boolean;
}) {
  return (
    <>
      <div className="truncate text-ui font-semibold leading-tight">
        {title}
      </div>
      {titleOnly ? null : (
        <div className="truncate text-ui font-medium leading-tight opacity-90">
          {timeRange}
        </div>
      )}
    </>
  );
}

/** Starts closer together than this sit side by side in equal columns. */
const SAME_START_MINUTES = 15;
/** How far an event inside a longer one is indented when it sits on top. */
const NESTED_INDENT_PX = 10;

type TimedLayout = {
  start: number;
  end: number;
  leftPct: number;
  rightPct: number;
  indentPx: number;
  z: number;
  stacked: boolean;
};

/**
 * Google Calendar style overlap layout. Items must be sorted by start, longer
 * first. Each item is placed against the topmost earlier item it overlaps:
 * - about the same start: the two share the space side by side;
 * - inside the earlier one: sits on top, indented a little;
 * - only partly overlapping: sits on top, starting halfway across.
 */
export function layoutTimedEvents(
  items: { start: number; end: number }[]
): TimedLayout[] {
  const placed: TimedLayout[] = [];
  items.forEach((item, index) => {
    const z = Math.min(index + 1, 19);
    const under = placed.filter((p) => p.start < item.end && p.end > item.start);
    const parent = under[under.length - 1];
    if (!parent) {
      placed.push({ ...item, leftPct: 0, rightPct: 0, indentPx: 0, z, stacked: false });
      return;
    }
    const mid =
      parent.leftPct + (100 - parent.leftPct - parent.rightPct) / 2;
    if (item.start - parent.start < SAME_START_MINUTES) {
      const rightPct = parent.rightPct;
      parent.rightPct = 100 - mid;
      placed.push({ ...item, leftPct: mid, rightPct, indentPx: 0, z, stacked: false });
    } else if (item.end <= parent.end) {
      placed.push({
        ...item,
        leftPct: parent.leftPct,
        rightPct: parent.rightPct,
        indentPx: parent.indentPx + NESTED_INDENT_PX,
        z,
        stacked: true,
      });
    } else {
      placed.push({
        ...item,
        leftPct: mid,
        rightPct: parent.rightPct,
        indentPx: 0,
        z,
        stacked: true,
      });
    }
  });
  return placed;
}

export function timedLayoutStyle(layout: TimedLayout) {
  return {
    left: `calc(${layout.leftPct}% + ${layout.indentPx}px)`,
    right: `calc(${layout.rightPct}% + 8px)`,
    zIndex: layout.z,
  };
}

function busyOverlapsDay(
  block: CalendarBusyBlock,
  day: DateTime,
  timezone: string
): boolean {
  const dayStart = day.startOf("day");
  const dayEnd = dayStart.plus({ days: 1 });
  const start = DateTime.fromISO(block.starts_at, { zone: timezone });
  const end = DateTime.fromISO(block.ends_at, { zone: timezone });
  if (!start.isValid || !end.isValid) return false;
  return start < dayEnd && end > dayStart;
}

function TimedDayGrid({
  days,
  timezone,
  byDay,
  busyBlocks,
  showAppointments,
  showBlocked,
  now,
  onSelectCall,
  onDayHeaderClick,
}: {
  days: DateTime[];
  timezone: string;
  byDay: Map<string, CallRow[]>;
  busyBlocks: CalendarBusyBlock[];
  showAppointments: boolean;
  showBlocked: boolean;
  now: DateTime;
  onSelectCall?: (row: CallRow) => void;
  onDayHeaderClick?: (day: DateTime) => void;
}) {
  const hours = Array.from({ length: GRID_HOURS }, (_, i) => i + GRID_START_HOUR);
  const colTemplate = `4.25rem repeat(${days.length}, minmax(0, 1fr))`;

  return (
    <div className="overflow-x-auto">
      <div className={days.length > 1 ? "min-w-[720px]" : "min-w-[320px]"}>
        <div
          className="grid border-b border-slate-100"
          style={{ gridTemplateColumns: colTemplate }}
        >
          <div />
          {days.map((d) => {
            const isToday = d.hasSame(now, "day");
            const headerClass = `px-2 py-2 text-center text-xs font-semibold ${
              isToday ? "text-sky-700" : "text-slate-600"
            } ${onDayHeaderClick ? "hover:bg-slate-50" : ""}`;
            const label = (
              <>
                <div>{d.toFormat("ccc")}</div>
                <div className="text-sm">{d.toFormat("d")}</div>
              </>
            );
            if (onDayHeaderClick) {
              return (
                <button
                  key={d.toISODate()}
                  type="button"
                  onClick={() => onDayHeaderClick(d)}
                  className={headerClass}
                >
                  {label}
                </button>
              );
            }
            return (
              <div key={d.toISODate()} className={headerClass}>
                {label}
              </div>
            );
          })}
        </div>

        {showBlocked &&
        busyBlocks.some((block) => days.some((d) => busyOverlapsDay(block, d, timezone) && block.all_day)) ? (
          <div
            className="grid border-b border-slate-100"
            style={{ gridTemplateColumns: colTemplate }}
          >
            <div className="px-1 py-1 text-ui font-medium text-slate-700">
              All day
            </div>
            {days.map((d) => {
              const allDay = busyBlocks.filter(
                (block) =>
                  block.all_day && busyOverlapsDay(block, d, timezone)
              );
              return (
                <div
                  key={`${d.toISODate()}-allday`}
                  className="min-h-[1.75rem] space-y-0.5 border-l border-slate-100 px-1 py-1"
                >
                  {allDay.map((block) => (
                    <div
                      key={block.id}
                      className={`truncate rounded-sm border px-1 py-0.5 text-caption font-semibold ${blockedSlotCalendarClass}`}
                      title={block.title}
                    >
                      {block.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ) : null}

        <div
          className="relative grid"
          style={{ gridTemplateColumns: colTemplate }}
        >
          <div className="border-r border-slate-100">
            {hours.map((h) => (
              <div
                key={h}
                className="border-b border-slate-50 pr-2 pt-0.5 text-right text-ui font-medium leading-none text-slate-700"
                style={{ height: HOUR_PX }}
              >
                {DateTime.fromObject({ hour: h }).toFormat("h a")}
              </div>
            ))}
          </div>

          {days.map((d) => {
            const key = d.toISODate()!;
            const dayCalls = showAppointments ? byDay.get(key) ?? [] : [];
            const dayBusy = showBlocked
              ? busyBlocks.filter(
                  (block) =>
                    !block.all_day && busyOverlapsDay(block, d, timezone)
                )
              : [];
            const isToday = d.hasSame(now, "day");
            const dayStart = d.set({ hour: GRID_START_HOUR, minute: 0 });
            const dayEnd = d.startOf("day").plus({ days: 1 });
            type TimedItem =
              | { kind: "busy"; block: CalendarBusyBlock; start: DateTime; end: DateTime }
              | { kind: "call"; call: CallRow; start: DateTime; end: DateTime };
            const items: TimedItem[] = [];
            const callTimes = new Set<string>();
            for (const call of dayCalls) {
              if (!call.start_time) continue;
              const start = DateTime.fromISO(call.start_time, { zone: timezone });
              const end = call.end_time
                ? DateTime.fromISO(call.end_time, { zone: timezone })
                : start.plus({ minutes: 30 });
              callTimes.add(`${start.toMillis()}:${end.toMillis()}`);
              items.push({ kind: "call", call, start, end });
            }
            for (const block of dayBusy) {
              const start = DateTime.fromISO(block.starts_at, { zone: timezone });
              const end = DateTime.fromISO(block.ends_at, { zone: timezone });
              // A booking made here is also in Google: show the call once.
              if (callTimes.has(`${start.toMillis()}:${end.toMillis()}`)) continue;
              items.push({
                kind: "busy",
                block,
                start: start < dayStart ? dayStart : start,
                end: end > dayEnd ? dayEnd : end,
              });
            }
            const positioned = items.map((item) => {
              const topMin = Math.max(0, item.start.diff(dayStart, "minutes").minutes);
              const dur = Math.max(20, item.end.diff(item.start, "minutes").minutes);
              return { item, topMin, dur };
            });
            positioned.sort(
              (a, b) =>
                a.topMin - b.topMin ||
                b.dur - a.dur ||
                (a.item.kind === "call" ? -1 : 1) - (b.item.kind === "call" ? -1 : 1)
            );
            const layouts = layoutTimedEvents(
              positioned.map((p) => ({ start: p.topMin, end: p.topMin + p.dur }))
            );
            return (
              <div
                key={key}
                className={`relative border-r border-slate-100 ${
                  isToday ? "bg-sky-50/30" : ""
                }`}
              >
                {hours.map((h) => (
                  <div
                    key={h}
                    className="border-b border-slate-50"
                    style={{ height: HOUR_PX }}
                  />
                ))}
                {positioned.map(({ item, topMin, dur }, index) => {
                  const layout = layouts[index];
                  const top = (topMin / 60) * HOUR_PX;
                  const height = (dur / 60) * HOUR_PX;
                  const style = {
                    ...timedLayoutStyle(layout),
                    top,
                    height: Math.min(height, HOUR_PX * GRID_HOURS - top),
                  };
                  const stackedClass = layout.stacked ? "ring-1 ring-white" : "";
                  const titleOnly = dur < TITLE_ONLY_UNDER_MINUTES;
                  const padClass = titleOnly ? "py-0.5" : "py-1";
                  const timeRange = formatEventCardTimeRange(item.start, item.end);
                  if (item.kind === "busy") {
                    return (
                      <div
                        key={item.block.id}
                        className={`absolute overflow-hidden rounded-r-md border px-1.5 ${padClass} text-left ${blockedSlotCalendarClass} ${stackedClass}`}
                        style={style}
                        title={`${item.block.title} · ${timeRange}`}
                      >
                        <EventCardCopy
                          title={item.block.title}
                          timeRange={timeRange}
                          titleOnly={titleOnly}
                        />
                      </div>
                    );
                  }
                  const call = item.call;
                  return (
                    <button
                      key={call.id}
                      type="button"
                      data-tour="calls-event"
                      onClick={() => onSelectCall?.(call)}
                      className={`absolute overflow-hidden rounded-r-md border px-1.5 ${padClass} text-left shadow-sm ${callStatusCalendarClass(call.status_normalized)} ${stackedClass}`}
                      style={style}
                      title={`${getCallDisplayName(call)} · ${call.prospect_name} · ${timeRange}`}
                    >
                      <EventCardCopy
                        title={call.prospect_name || getCallDisplayName(call)}
                        timeRange={timeRange}
                        titleOnly={titleOnly}
                      />
                    </button>
                  );
                })}
                {isToday ? (
                  <div
                    className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-rose-500"
                    style={{
                      top: Math.max(
                        0,
                        (now.diff(dayStart, "minutes").minutes / 60) * HOUR_PX
                      ),
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CallsWeekView({
  calls,
  timezone,
  selectedCalendarNames,
  selectedCoachIds,
  viewType,
  search = "",
  settingsHref,
  onSelectCall,
}: Props) {
  const { impersonatingCoachId } = useImpersonation();
  const [anchor, setAnchor] = useState(() => new Date());
  const [range, setRange] = useState<CalendarRange>("week");
  // Start from events already loaded this session, so coming back is instant.
  const [initialBusy] = useState(() => {
    const [from, to] = rangeBoundsIso(
      DateTime.fromJSDate(anchor).setZone(timezone).startOf("day"),
      "week"
    );
    return busyCache.get(busyKey(impersonatingCoachId, from, to))?.data ?? null;
  });
  const [busyBlocks, setBusyBlocks] = useState<CalendarBusyBlock[]>(
    () => initialBusy?.blocks ?? []
  );
  const [busyConnected, setBusyConnected] = useState(
    () => initialBusy?.connected ?? true
  );
  const [busyError, setBusyError] = useState<string | null>(
    () => initialBusy?.error ?? null
  );
  const [busyLoading, setBusyLoading] = useState(false);

  const now = DateTime.now().setZone(timezone);
  const cursor = DateTime.fromJSDate(anchor).setZone(timezone).startOf("day");
  const weekStart = startOfWeekMonday(cursor);
  const monthStart = cursor.startOf("month");
  const monthGridStart = startOfWeekMonday(monthStart);

  const days = useMemo(() => {
    if (range === "day") return [cursor];
    if (range === "week") {
      return Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i }));
    }
    return Array.from({ length: 42 }, (_, i) =>
      monthGridStart.plus({ days: i })
    );
  }, [range, cursor, weekStart, monthGridStart]);

  const rangeStartIso = days[0]?.startOf("day").toUTC().toISO() ?? "";
  const rangeEndIso =
    days[days.length - 1]?.endOf("day").toUTC().toISO() ?? "";

  useEffect(() => {
    if (!rangeStartIso || !rangeEndIso) return;
    let cancelled = false;
    function apply(data: BusyLoad) {
      setBusyBlocks(data.blocks);
      setBusyConnected(data.connected);
      setBusyError(data.error);
      setBusyLoading(false);
    }
    const cached = busyCache.get(busyKey(impersonatingCoachId, rangeStartIso, rangeEndIso));
    if (cached?.data) apply(cached.data);
    else setBusyLoading(true);

    const stale = !cached?.data || Date.now() - cached.at > BUSY_FRESH_MS;
    const load = stale
      ? loadBusy(impersonatingCoachId, rangeStartIso, rangeEndIso)
      : Promise.resolve(cached?.data ?? null);
    void load.then((data) => {
      if (cancelled || !data) return;
      apply(data);
      // Fetch the next and previous range ahead, so the arrows feel instant.
      const unit = range === "day" ? "days" : range === "week" ? "weeks" : "months";
      const base = DateTime.fromISO(rangeStartIso).setZone(timezone);
      const pivot = range === "month" ? base.plus({ days: 7 }).startOf("month") : base;
      for (const direction of [1, -1]) {
        const [from, to] = rangeBoundsIso(pivot.plus({ [unit]: direction }), range);
        const near = busyCache.get(busyKey(impersonatingCoachId, from, to));
        if (!near?.data && !near?.pending) void loadBusy(impersonatingCoachId, from, to);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rangeStartIso, rangeEndIso, impersonatingCoachId, range, timezone]);

  const showAppointments = viewType !== "blocked";
  const showBlocked = viewType !== "appointments";

  const filtered = useMemo(() => {
    const rows = filterCalls(calls, selectedCalendarNames, selectedCoachIds);
    if (!search.trim()) return rows;
    return rows.filter((row) => callMatchesSearch(row, search));
  }, [calls, selectedCalendarNames, selectedCoachIds, search]);

  const dayKeys = days.map((d) => d.toISODate()!);
  const byDay = useMemo(
    () => groupByDay(filtered, timezone, dayKeys),
    [filtered, timezone, dayKeys]
  );

  const rangeLabel =
    range === "day"
      ? cursor.toFormat("EEEE d MMMM yyyy")
      : range === "week"
        ? `${weekStart.toFormat("d MMM")} – ${weekStart
            .plus({ days: 6 })
            .toFormat("d MMM yyyy")}`
        : monthStart.toFormat("MMMM yyyy");

  function step(direction: -1 | 1) {
    const unit =
      range === "day" ? "days" : range === "week" ? "weeks" : "months";
    const base = range === "month" ? monthStart : range === "week" ? weekStart : cursor;
    setAnchor(base.plus({ [unit]: direction }).toJSDate());
  }

  function goToDay(day: DateTime) {
    setAnchor(day.toJSDate());
    setRange("day");
  }

  return (
    <div data-tour="calls-calendar" className={cardClass("plain", "scroll-mt-20 overflow-hidden")}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={buttonClass("second", "small")}
            onClick={() => setAnchor(new Date())}
          >
            Today
          </button>
          <button
            type="button"
            aria-label={`Previous ${range}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={() => step(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Next ${range}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={() => step(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <p className="text-sm font-semibold text-slate-900">{rangeLabel}</p>
          <div
            className="inline-flex h-8 overflow-hidden rounded-lg border border-slate-200 bg-white"
            role="group"
            aria-label="Calendar range"
          >
            {(
              [
                ["day", "Day"],
                ["week", "Week"],
                ["month", "Month"],
              ] as const
            ).map(([value, label]) => {
              const selected = range === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRange(value)}
                  className={`px-2.5 text-xs font-semibold ${
                    selected
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-col items-start gap-1 sm:items-end">
          <CallsCalendarKey />
          <p className="text-xs text-slate-500">{timezone}</p>
        </div>
      </div>

      {/* Bookings work without a calendar, so this asks rather than blocks. */}
      {viewType !== "appointments" &&
      !busyLoading &&
      !busyConnected &&
      !busyError &&
      settingsHref ? (
        <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-white to-sky-50/40 px-4 py-3">
          <ConnectNudge
            dismissKey="calls-calendar-nudge-dismissed"
            icon={
              <ConnectGateIcon>
                <CalendarDays className="h-4 w-4" strokeWidth={2} />
              </ConnectGateIcon>
            }
            title="Connect your calendar"
            description="See your Google or Outlook events next to your calls, so your whole week is in one place."
            action={{ label: "Connect calendar", href: settingsHref }}
            details="Your bookings work either way. Connecting also keeps busy times off your booking page and adds meeting links to new calls. You can disconnect it any time in Calendar settings."
          />
        </div>
      ) : null}

      {viewType !== "appointments" && busyError ? (
        <div className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
          <p>{busyError}</p>
          {settingsHref ? (
            <p className="mt-1">
              <Link
                href={settingsHref}
                className="font-medium text-amber-950 underline decoration-amber-400 underline-offset-2 hover:text-amber-800"
              >
                Reconnect in Calendar settings
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      {range === "month" ? (
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 border-b border-slate-100">
              {Array.from({ length: 7 }, (_, i) =>
                monthGridStart.plus({ days: i })
              ).map((d) => (
                <div
                  key={d.toFormat("ccc")}
                  className="px-2 py-2 text-center text-kicker font-semibold uppercase text-slate-500"
                >
                  {d.toFormat("ccc")}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const key = d.toISODate()!;
                const inMonth = d.hasSame(monthStart, "month");
                const isToday = d.hasSame(now, "day");
                const dayCalls = showAppointments ? byDay.get(key) ?? [] : [];
                const dayBusy = showBlocked
                  ? busyBlocks.filter((block) => busyOverlapsDay(block, d, timezone))
                  : [];
                const visibleBusy = dayBusy.slice(0, Math.max(0, MONTH_VISIBLE - dayCalls.length));
                const extra = Math.max(
                  0,
                  dayCalls.length + dayBusy.length - MONTH_VISIBLE
                );
                return (
                  <div
                    key={key}
                    className={`min-h-[7.5rem] border-b border-r border-slate-100 p-1.5 ${
                      isToday ? "bg-sky-50/40" : inMonth ? "bg-white" : "bg-slate-50/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => goToDay(d)}
                      className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday
                          ? "bg-sky-600 text-white"
                          : inMonth
                            ? "text-slate-800 hover:bg-slate-100"
                            : "text-slate-400 hover:bg-slate-100"
                      }`}
                      aria-label={`Open ${d.toFormat("d MMMM")}`}
                    >
                      {d.toFormat("d")}
                    </button>
                    <ul className="space-y-0.5">
                      {visibleBusy.map((block) => (
                        <li key={block.id}>
                          <div
                            className={`truncate rounded px-1 py-0.5 text-left text-caption font-semibold ${blockedSlotCalendarClass}`}
                            title={block.title}
                          >
                            {block.title}
                          </div>
                        </li>
                      ))}
                      {dayCalls
                        .slice(0, Math.max(0, MONTH_VISIBLE - visibleBusy.length))
                        .map((call) => {
                        const start = call.start_time
                          ? DateTime.fromISO(call.start_time, { zone: timezone })
                          : null;
                        return (
                          <li key={call.id}>
                            <button
                              type="button"
                              onClick={() => onSelectCall?.(call)}
                              className={`block w-full truncate rounded px-1 py-0.5 text-left text-caption font-semibold ${callStatusCalendarClass(
                                call.status_normalized
                              )}`}
                              title={`${getCallDisplayName(call)} · ${call.prospect_name}`}
                            >
                              {start ? `${formatCompactTime(start.toJSDate())} ` : ""}
                              {call.prospect_name || getCallDisplayName(call)}
                            </button>
                          </li>
                        );
                      })}
                      {extra > 0 ? (
                        <li>
                          <button
                            type="button"
                            onClick={() => goToDay(d)}
                            className="w-full px-1 text-left text-caption font-medium text-sky-700 hover:underline"
                          >
                            +{extra} more
                          </button>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <TimedDayGrid
          days={days}
          timezone={timezone}
          byDay={byDay}
          busyBlocks={busyBlocks}
          showAppointments={showAppointments}
          showBlocked={showBlocked}
          now={now}
          onSelectCall={onSelectCall}
          onDayHeaderClick={range === "week" ? goToDay : undefined}
        />
      )}
    </div>
  );
}
