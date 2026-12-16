"use client";

import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  EventCardCopy,
  formatEventCardTimeRange,
  layoutTimedEvents,
  timedLayoutStyle,
} from "@/components/calls/CallsWeekView";
import {
  CoachSearchCombobox,
  type SupportCreateTicketCoachOption,
} from "@/components/support/SupportCreateTicketComposer";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass, fieldLabelClass } from "@/components/ui/Field";
import { blockedSlotCalendarClass, callStatusCalendarClass } from "@/lib/callStatusUi";
import { supabaseClient } from "@/lib/supabaseClient";
import {
  SUPPORT_CALL_HOSTS,
  supportCallHostDisplayName,
  type SupportCallHostSlug,
} from "@/lib/support/supportCallHosts";
import {
  SUPPORT_CALL_KINDS,
  type SupportCalendarEvent,
  type SupportCallKind,
} from "@/lib/support/supportCallKinds";
import { authorDisplayName } from "@/lib/support/tickets";

/**
 * Support → Calendar (job 434): Zander's or Pam's week with their busy times.
 * Click a free time to book a coach's call there. Drawn like Calls → Calendar.
 */

const GRID_START_HOUR = 7;
const GRID_HOURS = 14;
const HOUR_PX = 64;
const SNAP_MINUTES = 15;
const LENGTHS = [20, 30, 45, 60];
const FRESH_MS = 60_000;

type WeekLoad = {
  defaultMinutes: number;
  connected: boolean;
  error: string | null;
  events: SupportCalendarEvent[];
};

type CoachOption = SupportCreateTicketCoachOption & { access_removed_at?: string | null };

// Weeks already read, so flicking between Zander and Pam is instant. Refreshed after a minute.
const weekCache = new Map<string, { at: number; data: WeekLoad }>();

async function authHeaders(): Promise<Record<string, string> | null> {
  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : null;
}

async function loadWeek(host: string, from: string, to: string): Promise<WeekLoad> {
  const headers = await authHeaders();
  if (!headers) throw new Error("You need to be signed in.");
  const res = await fetch(
    `/api/admin/support/calendar?host=${host}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    { headers }
  );
  const body = (await res.json().catch(() => ({}))) as {
    error?: string | null;
    default_minutes?: number;
    connected?: boolean;
    events?: SupportCalendarEvent[];
  };
  if (!res.ok) throw new Error(body.error || "Could not load the calendar.");
  const data: WeekLoad = {
    defaultMinutes: body.default_minutes || 20,
    connected: body.connected !== false,
    error: body.error?.trim() || null,
    events: body.events ?? [],
  };
  weekCache.set(`${host}|${from}`, { at: Date.now(), data });
  return data;
}

function weekBounds(weekStart: DateTime): [string, string] {
  return [
    weekStart.startOf("day").toUTC().toISO() ?? "",
    weekStart.plus({ days: 6 }).endOf("day").toUTC().toISO() ?? "",
  ];
}

/** "BCA Kick-off Call : Jane Smith & Pam" shows as "Kick-off: Jane Smith"; a support call as just the name. */
function cardTitle(event: SupportCalendarEvent): string {
  const m = /^BCA (.+?) Call : (.+?)(?: & [^&]+)?$/.exec(event.title);
  if (!event.bca || !m) return event.title;
  return m[1] === "Support" ? m[2] : `${m[1]}: ${m[2]}`;
}

const sameTimes = (a: { starts_at: string; ends_at: string }, b: { starts_at: string; ends_at: string }) =>
  Date.parse(a.starts_at) === Date.parse(b.starts_at) && Date.parse(a.ends_at) === Date.parse(b.ends_at);

export function SupportCalendar({
  coaches,
  defaultHost,
}: {
  coaches: CoachOption[];
  defaultHost: SupportCallHostSlug;
}) {
  const [host, setHost] = useState<SupportCallHostSlug>(defaultHost);
  // Times show in your own time, like Google Calendar.
  const [timezone, setTimezone] = useState("Europe/London");
  const [anchor, setAnchor] = useState(() => new Date());
  const [week, setWeek] = useState<WeekLoad | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Booked here: shown at once, until the calendar has it too. */
  const [justBooked, setJustBooked] = useState<SupportCalendarEvent[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const [draft, setDraft] = useState<DateTime | null>(null);
  const [coachId, setCoachId] = useState("");
  const [kind, setKind] = useState<SupportCallKind>("support");
  const [minutes, setMinutes] = useState(20);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const now = DateTime.now().setZone(timezone);
  const cursor = DateTime.fromJSDate(anchor).setZone(timezone).startOf("day");
  const weekStart = cursor.minus({ days: cursor.weekday - 1 });
  const [fromIso, toIso] = weekBounds(weekStart);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => DateTime.fromISO(fromIso).setZone(timezone).plus({ days: i })),
    [fromIso, timezone]
  );
  const defaultMinutes = week?.defaultMinutes ?? 20;

  useEffect(() => {
    let cancelled = false;
    const cached = weekCache.get(`${host}|${fromIso}`);
    if (cached) {
      setWeek(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLoadError(null);
    if (cached && refreshKey === 0 && Date.now() - cached.at < FRESH_MS) return;
    loadWeek(host, fromIso, toIso)
      .then((data) => {
        if (cancelled) return;
        setWeek(data);
        setLoading(false);
        // Read the other calendar for this week too, so switching is instant.
        for (const other of SUPPORT_CALL_HOSTS) {
          if (other.slug !== host && !weekCache.has(`${other.slug}|${fromIso}`)) {
            void loadWeek(other.slug, fromIso, toIso).catch(() => null);
          }
        }
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setLoadError(err.message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [host, fromIso, toIso, refreshKey]);

  useEffect(() => {
    setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London");
  }, []);

  // The length follows the call type (and the host's support call length).
  useEffect(() => {
    const preset = SUPPORT_CALL_KINDS.find((k) => k.id === kind)?.minutes;
    setMinutes(preset ?? defaultMinutes);
  }, [kind, defaultMinutes]);

  const events = useMemo(() => {
    const loaded = week?.events ?? [];
    const mine = justBooked.filter((b) => !loaded.some((e) => sameTimes(e, b)));
    return [...loaded, ...mine];
  }, [week, justBooked]);

  const draftEnd = draft?.plus({ minutes });
  const clash = useMemo(() => {
    if (!draft || !draftEnd) return null;
    return (
      events.find(
        (e) =>
          !e.all_day &&
          Date.parse(e.starts_at) < draftEnd.toMillis() &&
          Date.parse(e.ends_at) > draft.toMillis()
      ) ?? null
    );
  }, [draft, draftEnd, events]);

  const coachOptions = useMemo(() => coaches.filter((c) => !c.access_removed_at), [coaches]);
  const coach = coachOptions.find((c) => c.id === coachId) ?? null;
  const kindDef = SUPPORT_CALL_KINDS.find((k) => k.id === kind)!;
  const hostName = supportCallHostDisplayName(host);

  function pickTime(e: MouseEvent<HTMLDivElement>, day: DateTime) {
    const top = e.currentTarget.getBoundingClientRect().top;
    const offset = Math.floor(((e.clientY - top) / HOUR_PX) * (60 / SNAP_MINUTES)) * SNAP_MINUTES;
    const start = day.set({ hour: GRID_START_HOUR, minute: 0, second: 0, millisecond: 0 }).plus({ minutes: offset });
    if (start < now.minus({ minutes: SNAP_MINUTES })) return;
    setDraft(start);
    setBookError(null);
    setNotice(null);
  }

  function setDraftClock(value: string) {
    const [hh, mm] = value.split(":").map(Number);
    if (!draft || !Number.isFinite(hh) || !Number.isFinite(mm)) return;
    setDraft(draft.set({ hour: hh, minute: mm }));
  }

  function step(direction: -1 | 1) {
    setAnchor(weekStart.plus({ weeks: direction }).toJSDate());
  }

  const book = useCallback(async () => {
    if (!draft || !coach || booking) return;
    setBooking(true);
    setBookError(null);
    const headers = await authHeaders();
    if (!headers) {
      setBooking(false);
      setBookError("You need to be signed in.");
      return;
    }
    const res = await fetch("/api/admin/support/calendar", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        host_slug: host,
        coach_id: coach.id,
        kind,
        starts_at: draft.toUTC().toISO(),
        duration_minutes: minutes,
      }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as {
      error?: string;
      starts_at?: string;
      ends_at?: string;
      display?: { date?: string; time_range?: string };
      guest_email?: string;
    };
    setBooking(false);
    if (!res?.ok || !body.starts_at || !body.ends_at) {
      setBookError(body?.error || "Could not book that time.");
      return;
    }
    const name = authorDisplayName(coach);
    const callName = kind === "support" ? "Support Call" : `${kindDef.label} Call`;
    setJustBooked((prev) => [
      ...prev,
      {
        id: `booked-${body.starts_at}`,
        starts_at: body.starts_at!,
        ends_at: body.ends_at!,
        title: `BCA ${callName} : ${name} & ${hostName}`,
        all_day: false,
        bca: true,
      },
    ]);
    const start = DateTime.fromISO(body.starts_at, { zone: timezone });
    const when = `${start.toFormat("cccc d MMM")}, ${formatEventCardTimeRange(start, DateTime.fromISO(body.ends_at, { zone: timezone }))}`;
    setNotice(`${kindDef.label} call with ${name} booked for ${when}. Invite sent to ${body.guest_email}.`);
    setDraft(null);
    setCoachId("");
    weekCache.delete(`${host}|${fromIso}`);
    setRefreshKey((k) => k + 1);
  }, [booking, coach, draft, fromIso, host, hostName, kind, kindDef.label, minutes, timezone]);

  const hours = Array.from({ length: GRID_HOURS }, (_, i) => i + GRID_START_HOUR);
  const colTemplate = `4.25rem repeat(7, minmax(0, 1fr))`;
  const allDay = days.map((d) =>
    events.filter(
      (e) =>
        e.all_day &&
        Date.parse(e.starts_at) < d.endOf("day").toMillis() &&
        Date.parse(e.ends_at) > d.startOf("day").toMillis()
    )
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass("second", "small")} onClick={() => setAnchor(new Date())}>
            Today
          </button>
          <button
            type="button"
            aria-label="Previous week"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={() => step(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next week"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={() => step(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <p className="text-sm font-semibold text-slate-900">
            {`${weekStart.toFormat("d MMM")} – ${weekStart.plus({ days: 6 }).toFormat("d MMM yyyy")}`}
          </p>
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Loading" /> : null}
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-slate-500 sm:block">{timezone}</p>
          <div
            className="inline-flex h-8 overflow-hidden rounded-lg border border-slate-200 bg-white"
            role="group"
            aria-label="Whose calendar"
          >
            {SUPPORT_CALL_HOSTS.map((item) => (
              <button
                key={item.slug}
                type="button"
                aria-pressed={host === item.slug}
                onClick={() => setHost(item.slug)}
                className={`px-3 text-xs font-semibold ${
                  host === item.slug ? "bg-sky-600 text-white" : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.displayName}
              </button>
            ))}
          </div>
        </div>
      </div>

      {notice ? (
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950 md:px-6">
          <p>{notice}</p>
          <button type="button" aria-label="Close" onClick={() => setNotice(null)} className="rounded p-0.5 hover:bg-emerald-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      {loadError || week?.error || (week && !week.connected) ? (
        <div className="shrink-0 border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 md:px-6">
          {loadError ||
            week?.error ||
            `${hostName}'s calendar isn't connected, so busy times don't show. Calls still book.`}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto">
          <div className="min-w-[720px]">
            <div
              className="sticky top-0 z-30 grid border-b border-slate-100 bg-white"
              style={{ gridTemplateColumns: colTemplate }}
            >
              <div />
              {days.map((d, i) => {
                const isToday = d.hasSame(now, "day");
                return (
                  <div key={d.toISODate()} className="border-l border-slate-100">
                    <div className={`px-2 py-2 text-center text-xs font-semibold ${isToday ? "text-sky-700" : "text-slate-600"}`}>
                      <div>{d.toFormat("ccc")}</div>
                      <div className="text-sm">{d.toFormat("d")}</div>
                    </div>
                    {allDay[i].map((e) => (
                      <div
                        key={e.id}
                        className={`mx-1 mb-1 truncate rounded-sm border px-1 py-0.5 text-caption font-semibold ${blockedSlotCalendarClass}`}
                        title={e.title}
                      >
                        {e.title}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="relative grid" style={{ gridTemplateColumns: colTemplate }}>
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
                const dayStart = d.set({ hour: GRID_START_HOUR, minute: 0, second: 0, millisecond: 0 });
                const dayEnd = d.startOf("day").plus({ days: 1 });
                const isToday = d.hasSame(now, "day");
                const positioned = events
                  .filter(
                    (e) =>
                      !e.all_day &&
                      Date.parse(e.starts_at) < dayEnd.toMillis() &&
                      Date.parse(e.ends_at) > dayStart.toMillis()
                  )
                  .map((event) => {
                    const start = DateTime.fromISO(event.starts_at, { zone: timezone });
                    const end = DateTime.fromISO(event.ends_at, { zone: timezone });
                    const from = start < dayStart ? dayStart : start;
                    const to = end > dayEnd ? dayEnd : end;
                    const topMin = from.diff(dayStart, "minutes").minutes;
                    const dur = Math.max(20, to.diff(from, "minutes").minutes);
                    return { event, start, end, topMin, dur };
                  })
                  .sort((a, b) => a.topMin - b.topMin || b.dur - a.dur);
                const layouts = layoutTimedEvents(positioned.map((p) => ({ start: p.topMin, end: p.topMin + p.dur })));
                const draftHere = draft && draft.hasSame(d, "day") ? draft : null;
                const pastUntil = isToday
                  ? Math.max(0, now.diff(dayStart, "minutes").minutes)
                  : d < now.startOf("day")
                    ? GRID_HOURS * 60
                    : 0;
                return (
                  <div
                    key={d.toISODate()}
                    className={`relative cursor-pointer border-r border-slate-100 ${isToday ? "bg-sky-50/30" : ""}`}
                    onClick={(e) => pickTime(e, d)}
                  >
                    {hours.map((h) => (
                      <div key={h} className="border-b border-slate-50 hover:bg-slate-50/70" style={{ height: HOUR_PX }} />
                    ))}
                    {pastUntil > 0 ? (
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 bg-slate-100/50"
                        style={{ height: Math.min(pastUntil, GRID_HOURS * 60) / 60 * HOUR_PX }}
                      />
                    ) : null}
                    {positioned.map(({ event, start, end, topMin, dur }, index) => {
                      const layout = layouts[index];
                      const top = (topMin / 60) * HOUR_PX;
                      const timeRange = formatEventCardTimeRange(start, end);
                      const titleOnly = dur < 45;
                      return (
                        <div
                          key={event.id}
                          className={`absolute overflow-hidden rounded-r-md border px-1.5 text-left ${titleOnly ? "py-0.5" : "py-1"} ${
                            event.bca ? callStatusCalendarClass("booked") : blockedSlotCalendarClass
                          } ${layout.stacked ? "ring-1 ring-white" : ""}`}
                          style={{
                            ...timedLayoutStyle(layout),
                            top,
                            height: Math.min((dur / 60) * HOUR_PX, HOUR_PX * GRID_HOURS - top),
                          }}
                          title={`${event.title} · ${timeRange}`}
                        >
                          <EventCardCopy title={cardTitle(event)} timeRange={timeRange} titleOnly={titleOnly} />
                        </div>
                      );
                    })}
                    {draftHere && draftEnd ? (
                      <div
                        className="pointer-events-none absolute left-0 right-2 z-20 overflow-hidden rounded-r-md border-2 border-sky-600 bg-sky-100/90 px-1.5 py-0.5 text-sky-900 shadow-sm"
                        style={{
                          top: (draftHere.diff(dayStart, "minutes").minutes / 60) * HOUR_PX,
                          height: Math.max(20, (minutes / 60) * HOUR_PX),
                        }}
                      >
                        <EventCardCopy
                          title={coach ? authorDisplayName(coach) : "New call"}
                          timeRange={formatEventCardTimeRange(draftHere, draftEnd)}
                          titleOnly={minutes < 45}
                        />
                      </div>
                    ) : null}
                    {isToday ? (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-rose-500"
                        style={{ top: Math.max(0, (now.diff(dayStart, "minutes").minutes / 60) * HOUR_PX) }}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {draft && draftEnd ? (
          <aside
            aria-label="New call"
            className="w-80 shrink-0 overflow-y-auto border-l border-slate-200 bg-white p-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[75vh] max-lg:w-auto max-lg:border-l-0 max-lg:border-t max-lg:shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">New call with {hostName}</h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {draft.toFormat("ccc d MMM")}, {formatEventCardTimeRange(draft, draftEnd)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setDraft(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <span className={fieldLabelClass}>Coach</span>
                <CoachSearchCombobox coaches={coachOptions} value={coachId} onChange={setCoachId} autoOpen={!coachId} />
              </div>

              <div>
                <span className={fieldLabelClass}>Type</span>
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  {SUPPORT_CALL_KINDS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={kind === item.id}
                      onClick={() => setKind(item.id)}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold ring-1 ring-inset ${
                        kind === item.id
                          ? "bg-sky-600 text-white ring-sky-600"
                          : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className={fieldLabelClass}>Starts</span>
                  <input
                    type="time"
                    step={SNAP_MINUTES * 60}
                    value={draft.toFormat("HH:mm")}
                    onChange={(e) => setDraftClock(e.target.value)}
                    className={`mt-1.5 ${fieldClass("input", "small")}`}
                  />
                </label>
                <label className="block">
                  <span className={fieldLabelClass}>Minutes</span>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    list="support-calendar-lengths"
                    value={minutes}
                    onChange={(e) => setMinutes(Math.min(180, Math.max(5, Math.floor(Number(e.target.value)) || 20)))}
                    className={`mt-1.5 ${fieldClass("input", "small")}`}
                  />
                  <datalist id="support-calendar-lengths">
                    {LENGTHS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </label>
              </div>

              {clash ? (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  That overlaps {clash.title} ({formatEventCardTimeRange(
                    DateTime.fromISO(clash.starts_at, { zone: timezone }),
                    DateTime.fromISO(clash.ends_at, { zone: timezone })
                  )}). Pick a free time.
                </p>
              ) : null}
              {bookError ? <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-900">{bookError}</p> : null}

              <button
                type="button"
                disabled={!coach || booking || Boolean(clash)}
                onClick={() => void book()}
                className={`w-full ${buttonClass("main")}`}
              >
                {booking ? "Booking…" : `Book ${kindDef.label.toLowerCase()} call`}
              </button>
              <p className="text-xs leading-snug text-slate-500">
                {coach ? authorDisplayName(coach).split(" ")[0] : "The coach"} gets the usual calendar invite and
                confirmation email, with {hostName}&apos;s Zoom link.
              </p>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
