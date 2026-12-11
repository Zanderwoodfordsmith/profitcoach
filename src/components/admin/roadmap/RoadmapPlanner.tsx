"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, ExternalLink, Plus, Repeat, Search, X } from "lucide-react";
import { LessonImportTabs } from "@/components/admin/LessonImportTabs";
import { StickyPageHeader } from "@/components/layout/StickyPageHeader";
import { isClosedStage } from "@/lib/roadmap/projectTypes";
import { recurrenceLabel, repeatsOn } from "@/lib/roadmap/recurrence";
import { TEAM_MEMBERS, type RoadmapJob } from "@/lib/roadmap/types";
import type { PlannerEvent } from "@/app/api/admin/roadmap/planner/route";
import { OwnerBubble } from "./JobPlanFields";
import { MetaDropdown, StatusIcon, ViewToggle } from "./roadmapUi";
import { roadmapAuthHeaders, useRoadmapData } from "./useRoadmapData";

/**
 * Planner (11 Dec), after Stryv's Today view: one column per day with your
 * meetings (your Google Calendar, read only) and the jobs planned for that
 * day, repeating jobs on the days they come round, and on the left the jobs
 * still to plan. Drag a job onto a day to plan it; back to the left to unplan.
 */

type Span = "day" | "three" | "week";
const SPAN_KEY = "roadmap-planner-span";
const PERSON_KEY = "roadmap-planner-person";
const PROJECT_KEY = "roadmap-planner-project";

/** Open work that can be planned: to do through review. */
const OPEN = new Set(["up_next", "todo", "in_progress", "review"]);
const FINISHED = new Set(["done", "live"]);
const SIDEBAR_ORDER = ["in_progress", "review", "up_next", "todo"];

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toIso(new Date(y, m - 1, d + n));
}
function dateOf(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function mondayOf(iso: string): string {
  const dow = dateOf(iso).getDay();
  return addDays(iso, -((dow + 6) % 7));
}
function dayLabel(iso: string): { weekday: string; date: string } {
  const d = dateOf(iso);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
    date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
  };
}
function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
/** Whether a calendar event falls on this day (all-day events run start ≤ day < end). */
function eventOn(e: PlannerEvent, iso: string): boolean {
  if (e.allDay) return e.start <= iso && iso < (e.end || addDays(e.start, 1));
  return toIso(new Date(e.start)) === iso;
}

function readLocal<T extends string>(key: string, ok: readonly T[], fallback: T): T {
  try {
    const v = window.localStorage.getItem(key);
    return v && (ok as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Only a convenience.
  }
}

export function RoadmapPlanner() {
  const data = useRoadmapData();
  const { jobs, projects, patchJob, addJob } = data;
  const header = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    const el = header.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeaderHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [today] = useState(() => toIso(new Date()));
  const [start, setStart] = useState(today);
  const [span, setSpan] = useState<Span>(() => readLocal(SPAN_KEY, ["day", "three", "week"] as const, "day"));
  const [person, setPerson] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(PERSON_KEY);
    } catch {
      return null;
    }
  });
  const days = useMemo(() => {
    const first = span === "week" ? mondayOf(start) : start;
    const n = span === "day" ? 1 : span === "three" ? 3 : 7;
    return Array.from({ length: n }, (_, i) => addDays(first, i));
  }, [start, span]);
  const step = span === "day" ? 1 : span === "three" ? 3 : 7;

  // Meetings and repeating-job ticks for the days on screen.
  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [ticks, setTicks] = useState<Set<string>>(() => new Set());
  const [calendar, setCalendar] = useState<"connected" | "none" | "error" | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const from = days[0];
  const to = days[days.length - 1];
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await roadmapAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/admin/roadmap/planner?from=${from}&to=${to}`, { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as {
        me?: string | null;
        calendar?: "connected" | "none" | "error";
        events?: PlannerEvent[];
        ticks?: { job_id: string; on_date: string }[];
      } | null;
      if (cancelled || !body) return;
      setEvents(body.events ?? []);
      setCalendar(body.calendar ?? "none");
      setMe(body.me ?? null);
      setTicks(new Set((body.ticks ?? []).map((t) => `${t.job_id}|${t.on_date}`)));
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const who = person ?? me ?? "Zander";
  const pickPerson = (p: string) => {
    setPerson(p);
    remember(PERSON_KEY, p);
  };

  const tick = useCallback(async (job: RoadmapJob, iso: string, done: boolean) => {
    const key = `${job.id}|${iso}`;
    setTicks((prev) => {
      const next = new Set(prev);
      if (done) next.add(key);
      else next.delete(key);
      return next;
    });
    const headers = await roadmapAuthHeaders();
    if (headers) {
      await fetch("/api/admin/roadmap/planner", { method: "POST", headers, body: JSON.stringify({ jobId: job.id, onDate: iso, done }) }).catch(() => null);
    }
  }, []);

  const mine = useMemo(() => (jobs ?? []).filter((j) => j.assignee === who), [jobs, who]);
  const openProjects = useMemo(
    () => (projects ?? []).filter((p) => !isClosedStage(p.stage)).map((p) => p.name).sort((a, b) => a.localeCompare(b)),
    [projects],
  );

  const plan = (job: RoadmapJob, iso: string | null) =>
    void patchJob(job.id, { plannedOn: iso, ...(iso && !job.assignee ? { assignee: who } : {}) });

  // Drag a job (by id) onto a day, or back onto the list to unplan it.
  const [dragOver, setDragOver] = useState<string | null>(null);
  const dropTarget = (target: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(target ?? "list");
    },
    onDragLeave: () => setDragOver((cur) => (cur === (target ?? "list") ? null : cur)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      const job = (jobs ?? []).find((j) => j.id === e.dataTransfer.getData("text/plain"));
      if (job && job.planned_on !== target) plan(job, target);
    },
  });

  const rangeLabel =
    days.length === 1
      ? dateOf(days[0]).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
      : `${dayLabel(days[0]).date} – ${dayLabel(days[days.length - 1]).date}`;

  return (
    <div className="w-full">
      <StickyPageHeader rootRef={header} title="Projects & Jobs" tabs={<LessonImportTabs />} />
      <div className="mt-5 flex flex-wrap items-center gap-3 border-b border-slate-200/80 pb-4">
        <button
          type="button"
          onClick={() => setStart(today)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Today
        </button>
        <div className="flex items-center">
          <button type="button" aria-label="Back" onClick={() => setStart(addDays(start, -step))} className="rounded p-1 text-slate-500 hover:bg-slate-200/60">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Forward" onClick={() => setStart(addDays(start, step))} className="rounded p-1 text-slate-500 hover:bg-slate-200/60">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <h2 className="text-base font-semibold text-slate-900">{rangeLabel}</h2>
        <div className="ml-auto flex items-center gap-3">
          <MetaDropdown
            alignRight
            display={
              <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <OwnerBubble name={who} />
                {who === me ? `${who} (you)` : who}
              </span>
            }
            options={TEAM_MEMBERS.map((m) => ({
              key: m,
              selected: who === m,
              onSelect: () => pickPerson(m),
              node: (
                <span className="flex items-center gap-2">
                  <OwnerBubble name={m} />
                  {m}
                </span>
              ),
            }))}
          />
          <ViewToggle
            value={span}
            onChange={(next) => {
              setSpan(next);
              remember(SPAN_KEY, next);
            }}
            options={[
              { key: "day", label: "Day", icon: DayIcon(1) },
              { key: "three", label: "3 days", icon: DayIcon(3) },
              { key: "week", label: "Week", icon: DayIcon(7) },
            ]}
          />
        </div>
      </div>
      {data.error ? <p className="mt-3 text-sm font-medium text-rose-600">{data.error}</p> : null}
      {!jobs ? (
        <p className="py-10 text-sm text-slate-500">Loading the planner…</p>
      ) : (
        <div className="mt-4 grid gap-4 pb-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ToPlanList
            mine={mine}
            all={jobs}
            who={who}
            dropProps={dropTarget(null)}
            highlighted={dragOver === "list"}
            onPlan={(job) => plan(job, days.includes(today) ? today : days[0])}
            stickyTop={headerHeight}
          />
          <div className="grid min-w-0 gap-3" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((iso) => (
              <DayColumn
                key={iso}
                iso={iso}
                today={today}
                who={who}
                events={calendar === "connected" ? events.filter((e) => eventOn(e, iso)) : []}
                calendar={calendar}
                mine={mine}
                ticks={ticks}
                projects={openProjects}
                highlighted={dragOver === iso}
                dropProps={dropTarget(iso)}
                onTick={tick}
                onDone={(job, done) => void patchJob(job.id, { status: done ? "done" : "todo" })}
                onUnplan={(job) => plan(job, null)}
                onAdd={async (project, title) => {
                  remember(PROJECT_KEY, project);
                  return addJob(project, title, { assignee: who, plannedOn: iso });
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Columns icon for the Day / 3 days / Week switch. */
function DayIcon(n: number) {
  function Icon({ className }: { className?: string }) {
    const bars = n === 1 ? [0] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3, 4];
    const w = 12 / bars.length;
    return (
      <svg viewBox="0 0 14 14" className={className} aria-hidden>
        <rect x="0.75" y="0.75" width="12.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        {bars.slice(1).map((i) => (
          <path key={i} d={`M${1 + i * w} 1v12`} stroke="currentColor" strokeWidth="1.2" />
        ))}
      </svg>
    );
  }
  return Icon;
}

/** The left list: jobs to plan. Mine first; "Anyone's" finds any open job to pull in. */
function ToPlanList({
  mine,
  all,
  who,
  dropProps,
  highlighted,
  onPlan,
  stickyTop,
}: {
  mine: RoadmapJob[];
  all: RoadmapJob[];
  who: string;
  dropProps: React.HTMLAttributes<HTMLDivElement>;
  highlighted: boolean;
  onPlan: (job: RoadmapJob) => void;
  stickyTop: number;
}) {
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [query, setQuery] = useState("");
  const pool = scope === "mine" ? mine : all;
  const q = query.trim().toLowerCase();
  const list = pool
    .filter((j) => OPEN.has(j.status) && !j.planned_on && !j.recurrence)
    .filter((j) => !q || j.title.toLowerCase().includes(q) || String(j.job_number) === q.replace("#", "") || (j.project ?? "").toLowerCase().includes(q))
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        SIDEBAR_ORDER.indexOf(a.status) - SIDEBAR_ORDER.indexOf(b.status) ||
        a.sort_order - b.sort_order,
    );
  const shown = list.slice(0, 80);
  return (
    <aside
      {...dropProps}
      style={{ top: stickyTop + 12 }}
      className={`flex max-h-[calc(100dvh-12rem)] flex-col self-start rounded-lg border bg-white lg:sticky ${
        highlighted ? "border-sky-300 ring-2 ring-sky-100" : "border-slate-200"
      }`}
    >
      <div className="border-b border-slate-100 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">To plan</h3>
          <div className="flex overflow-hidden rounded-md border border-slate-200 text-caption font-medium">
            {(["mine", "all"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={`px-2 py-0.5 ${scope === s ? "bg-sky-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
              >
                {s === "mine" ? (who === "Zander" ? "Mine" : who) : "Anyone's"}
              </button>
            ))}
          </div>
        </div>
        <label className="mt-2 flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1 focus-within:border-sky-400">
          <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a job"
            className="w-full border-0 bg-transparent p-0 text-sm focus:outline-none focus:ring-0"
          />
        </label>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {shown.map((j) => (
          <li
            key={j.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", j.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            className="group flex cursor-grab items-start gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 active:cursor-grabbing"
          >
            <span className="mt-0.5">
              <StatusIcon status={j.status} />
            </span>
            <Link href={`/admin/roadmap/jobs/${j.job_number}`} className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm text-slate-800 group-hover:text-[#0c5290]">{j.title}</span>
              <span className="block truncate text-caption text-slate-400">
                #{j.job_number}
                {j.project ? ` · ${j.project}` : ""}
              </span>
            </Link>
            {scope === "all" && j.assignee ? <OwnerBubble name={j.assignee} /> : null}
            <button
              type="button"
              onClick={() => onPlan(j)}
              title="Plan for today"
              className="shrink-0 rounded px-1.5 py-0.5 text-caption font-medium text-sky-700 opacity-0 transition hover:bg-sky-50 focus-visible:opacity-100 group-hover:opacity-100"
            >
              Today
            </button>
          </li>
        ))}
        {!shown.length ? (
          <li className="px-2 py-6 text-center text-sm text-slate-400">
            {scope === "mine" ? `Nothing to plan for ${who}. Try "Anyone's", or give jobs an owner.` : "Nothing open matches."}
          </li>
        ) : null}
        {list.length > shown.length ? <li className="px-2 py-2 text-caption text-slate-400">{list.length - shown.length} more: search to find them.</li> : null}
      </ul>
    </aside>
  );
}

function DayColumn({
  iso,
  today,
  who,
  events,
  calendar,
  mine,
  ticks,
  projects,
  highlighted,
  dropProps,
  onTick,
  onDone,
  onUnplan,
  onAdd,
}: {
  iso: string;
  today: string;
  who: string;
  events: PlannerEvent[];
  calendar: "connected" | "none" | "error" | null;
  mine: RoadmapJob[];
  ticks: Set<string>;
  projects: string[];
  highlighted: boolean;
  dropProps: React.HTMLAttributes<HTMLElement>;
  onTick: (job: RoadmapJob, iso: string, done: boolean) => void;
  onDone: (job: RoadmapJob, done: boolean) => void;
  onUnplan: (job: RoadmapJob) => void;
  onAdd: (project: string, title: string) => Promise<RoadmapJob | null>;
}) {
  const isToday = iso === today;
  const past = iso < today;
  const { weekday, date } = dayLabel(iso);
  const planned = mine.filter((j) => j.planned_on === iso && !j.recurrence && j.status !== "vetoed");
  const repeating = mine.filter((j) => j.recurrence && repeatsOn(j.recurrence, iso) && !FINISHED.has(j.status) && j.status !== "vetoed");
  const overdue = isToday ? mine.filter((j) => j.planned_on && j.planned_on < today && !j.recurrence && OPEN.has(j.status)) : [];
  const allDay = events.filter((e) => e.allDay);
  const timed = events.filter((e) => !e.allDay);
  const openCount = planned.filter((j) => !FINISHED.has(j.status)).length + repeating.filter((j) => !ticks.has(`${j.id}|${iso}`)).length;

  return (
    <section
      {...dropProps}
      className={`flex min-h-[28rem] min-w-0 flex-col rounded-lg border bg-white ${
        highlighted ? "border-sky-300 ring-2 ring-sky-100" : isToday ? "border-sky-200" : "border-slate-200"
      } ${past ? "opacity-80" : ""}`}
    >
      <header className="flex items-baseline gap-2 border-b border-slate-100 px-3 py-2.5">
        <span className={`text-sm font-semibold ${isToday ? "text-sky-700" : "text-slate-900"}`}>{weekday}</span>
        <span className={`text-sm ${isToday ? "text-sky-700" : "text-slate-500"}`}>{date}</span>
        {isToday ? <span className="rounded bg-sky-600 px-1.5 py-px text-caption font-semibold text-white">Today</span> : null}
        <span className="ml-auto text-caption tabular-nums text-slate-400" title="Jobs left to do">
          {openCount || ""}
        </span>
      </header>

      {/* Meetings from the calendar, read only. */}
      {events.length ? (
        <ul className="space-y-1 border-b border-slate-100 px-2 py-2">
          {allDay.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
          {timed.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </ul>
      ) : isToday && calendar && calendar !== "connected" ? (
        <p className="border-b border-slate-100 px-3 py-2 text-caption text-slate-400">
          {calendar === "error" ? "Couldn't read your calendar just now." : "Connect Google Calendar in Calls settings to see meetings here."}
        </p>
      ) : null}

      <ul className="flex-1 space-y-0.5 p-1.5">
        {overdue.map((j) => (
          <PlannerJobRow key={j.id} job={j} note={`Planned ${dayLabel(j.planned_on!).date}`} late onDone={onDone} onUnplan={onUnplan} />
        ))}
        {repeating.map((j) => (
          <PlannerJobRow
            key={j.id}
            job={j}
            note={recurrenceLabel(j.recurrence) ?? undefined}
            repeating
            ticked={ticks.has(`${j.id}|${iso}`)}
            onTickDay={(done) => onTick(j, iso, done)}
            onDone={onDone}
            onUnplan={onUnplan}
          />
        ))}
        {planned.map((j) => (
          <PlannerJobRow key={j.id} job={j} onDone={onDone} onUnplan={onUnplan} />
        ))}
      </ul>
      <QuickAdd projects={projects} who={who} onAdd={onAdd} />
    </section>
  );
}

function EventRow({ event }: { event: PlannerEvent }) {
  return (
    <li>
      <a
        href={event.link ?? undefined}
        target="_blank"
        rel="noreferrer"
        title={event.title}
        className="group flex items-start gap-2 rounded-md bg-sky-50/70 px-2 py-1 text-sm hover:bg-sky-50"
      >
        <span className="w-11 shrink-0 pt-px text-caption tabular-nums text-sky-800">{event.allDay ? "All day" : timeOf(event.start)}</span>
        <span className="min-w-0 flex-1 truncate text-sky-950">{event.title}</span>
        <ExternalLink className="mt-1 h-3 w-3 shrink-0 text-sky-700 opacity-0 group-hover:opacity-100" aria-hidden />
      </a>
    </li>
  );
}

function PlannerJobRow({
  job,
  note,
  late = false,
  repeating = false,
  ticked = false,
  onTickDay,
  onDone,
  onUnplan,
}: {
  job: RoadmapJob;
  note?: string;
  late?: boolean;
  repeating?: boolean;
  ticked?: boolean;
  onTickDay?: (done: boolean) => void;
  onDone: (job: RoadmapJob, done: boolean) => void;
  onUnplan: (job: RoadmapJob) => void;
}) {
  const done = repeating ? ticked : FINISHED.has(job.status);
  return (
    <li
      draggable={!repeating}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", job.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={`group flex items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-slate-50 ${repeating ? "" : "cursor-grab active:cursor-grabbing"}`}
    >
      <button
        type="button"
        aria-pressed={done}
        aria-label={done ? "Mark as not done" : "Mark as done"}
        title={repeating ? (done ? "Done for this day" : "Tick for this day") : done ? "Done (Ready). Click to reopen" : "Mark done (moves it to Ready)"}
        onClick={() => (repeating ? onTickDay?.(!done) : onDone(job, !done))}
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
          done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 hover:border-emerald-500"
        }`}
      >
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
      </button>
      <Link href={`/admin/roadmap/jobs/${job.job_number}`} className="min-w-0 flex-1">
        <span className={`line-clamp-2 text-sm ${done ? "text-slate-400 line-through" : "text-slate-800 group-hover:text-[#0c5290]"}`}>{job.title}</span>
        <span className={`flex items-center gap-1 truncate text-caption ${late ? "text-rose-600" : "text-slate-400"}`}>
          {repeating ? <Repeat className="h-3 w-3 shrink-0" aria-hidden /> : null}
          {note ? `${note} · ` : ""}
          {job.project ?? `#${job.job_number}`}
        </span>
      </Link>
      {!repeating ? (
        <button
          type="button"
          onClick={() => onUnplan(job)}
          title="Take off this day"
          aria-label="Take off this day"
          className="shrink-0 rounded p-0.5 text-slate-300 opacity-0 transition hover:bg-slate-200/70 hover:text-slate-600 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </li>
  );
}

/** "+ Add a job" at the bottom of a day: the job is the person's, planned for that day, in the project picked. */
function QuickAdd({ projects, who, onAdd }: { projects: string[]; who: string; onAdd: (project: string, title: string) => Promise<RoadmapJob | null> }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [project, setProject] = useState<string>(() => {
    try {
      return window.localStorage.getItem(PROJECT_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [failed, setFailed] = useState(false);
  const chosen = projects.includes(project) ? project : projects.includes("Product improvements") ? "Product improvements" : (projects[0] ?? "");
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="m-1.5 mt-0 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-slate-400 hover:bg-slate-50 hover:text-slate-700"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Add a job
      </button>
    );
  }
  return (
    <form
      className="m-1.5 mt-0 rounded-md border border-slate-200 p-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = title.trim();
        if (!t || !chosen) return;
        setTitle("");
        setFailed(!(await onAdd(chosen, t)));
      }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder={`A job for ${who}, then Enter`}
        className="w-full border-0 bg-transparent p-0 text-sm focus:outline-none focus:ring-0"
      />
      <select
        value={chosen}
        onChange={(e) => setProject(e.target.value)}
        aria-label="Project"
        className="mt-1.5 w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-caption text-slate-600"
      >
        {projects.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      {failed ? <p className="mt-1 text-caption text-rose-600">That didn&apos;t save. Try again.</p> : null}
    </form>
  );
}
