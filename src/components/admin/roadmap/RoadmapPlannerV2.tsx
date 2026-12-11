"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, PanelLeft, PanelRight, Plus, Repeat, Search, X } from "lucide-react";
import { LessonImportTabs } from "@/components/admin/LessonImportTabs";
import { StickyPageHeader } from "@/components/layout/StickyPageHeader";
import { isClosedStage, type Department } from "@/lib/roadmap/projectTypes";
import { recurrenceLabel, repeatsOn } from "@/lib/roadmap/recurrence";
import { TEAM_MEMBERS, type RoadmapJob } from "@/lib/roadmap/types";
import type { PlannerEvent } from "@/app/api/admin/roadmap/planner/route";
import { OwnerBubble } from "./JobPlanFields";
import { MetaDropdown, StatusIcon, useDismiss } from "./roadmapUi";
import { jobSpace, projectSpace, visibleSpaces } from "./spaces";
import { roadmapAuthHeaders, useRoadmapData } from "./useRoadmapData";

/**
 * Planner V2 (11 Dec), Stryv's desktop planner: a toolbar, a list of jobs on
 * the left, the calendar (hour grid, or a month) in the middle and the chosen
 * day on the right. Calendar | Tasks swaps the middle for one column of jobs
 * per day and the right for that day's hour grid ("Timebox"). Drag a job onto
 * a time to block it out; drag its bottom edge to make it longer.
 * Beside V1 (RoadmapPlanner) until Zander picks.
 */

type Span = "3day" | "week" | "month";
type Mode = "calendar" | "tasks";
type Calendar = "connected" | "none" | "error" | null;
type Slot = { day: string; minutes: number };

const PREFS_KEY = "roadmap-planner-v2";
const PROJECT_KEY = "roadmap-planner-project";
const PX_PER_HOUR = 64;
const PX_PER_MIN = PX_PER_HOUR / 60;
const DEFAULT_MINUTES = 30;
const OPEN = new Set(["up_next", "todo", "in_progress", "review"]);
const FINISHED = new Set(["done", "live"]);
const SIDEBAR_ORDER = ["in_progress", "review", "up_next", "todo"];

/** Job blocks in their area's colour, white text, as Stryv colours blocks by life area. */
const AREA_BLOCK: Record<Department, string> = {
  Acquisition: "#062649",
  Product: "#157ab8",
  "Client Success": "#0c5290",
  Operations: "#475569",
  Personal: "#0f766e",
};

// ── dates ────────────────────────────────────────────────────────────────
function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dateOf(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(iso: string, n: number): string {
  const d = dateOf(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
function addMonths(iso: string, n: number): string {
  const d = dateOf(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth() + n, 1));
}
function mondayOf(iso: string): string {
  return addDays(iso, -((dateOf(iso).getDay() + 6) % 7));
}
function columnDates(selected: string, span: Span): string[] {
  if (span === "3day") return [selected, addDays(selected, 1), addDays(selected, 2)];
  const monday = mondayOf(selected);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
/** The month as whole weeks, Monday first, blanks outside the month. */
function monthCells(selected: string): (string | null)[] {
  const d = dateOf(selected);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => null);
  for (let day = 1; day <= last; day++) cells.push(toIso(new Date(d.getFullYear(), d.getMonth(), day)));
  while (cells.length % 7) cells.push(null);
  return cells;
}
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => dateOf(iso).toLocaleDateString("en-GB", o);
function minutesOfClock(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function clockOf(minutes: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 45, minutes));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
function timeLabel(minutes: number): string {
  return clockOf(minutes);
}
const snap = (m: number) => Math.round(m / 15) * 15;
function eventOn(e: PlannerEvent, iso: string): boolean {
  if (e.allDay) return e.start <= iso && iso < (e.end || addDays(e.start, 1));
  return toIso(new Date(e.start)) === iso;
}
function eventMinutes(e: PlannerEvent, iso: string): { start: number; end: number } {
  const s = new Date(e.start);
  const en = new Date(e.end || e.start);
  const start = s.getHours() * 60 + s.getMinutes();
  const end = toIso(en) === iso ? en.getHours() * 60 + en.getMinutes() : 24 * 60;
  return { start, end: Math.max(end, start + 15) };
}

// ── what's on a day ──────────────────────────────────────────────────────
type DayItems = { timed: RoadmapJob[]; untimed: RoadmapJob[]; repeating: RoadmapJob[]; overdue: RoadmapJob[] };
function itemsFor(jobs: RoadmapJob[], iso: string, today: string): DayItems {
  const planned = jobs.filter((j) => j.planned_on === iso && !j.recurrence && j.status !== "vetoed");
  return {
    timed: planned.filter((j) => j.planned_time).sort((a, b) => (a.planned_time! < b.planned_time! ? -1 : 1)),
    untimed: planned.filter((j) => !j.planned_time),
    repeating: jobs.filter((j) => j.recurrence && repeatsOn(j.recurrence, iso) && !FINISHED.has(j.status) && j.status !== "vetoed"),
    overdue: iso === today ? jobs.filter((j) => j.planned_on && j.planned_on < today && !j.recurrence && OPEN.has(j.status)) : [],
  };
}

type Prefs = { span: Span; mode: Mode; left: boolean; right: boolean; person: string | null; area: Department | "" };
const DEFAULT_PREFS: Prefs = { span: "3day", mode: "calendar", left: true, right: true, person: null, area: "" };

export function RoadmapPlannerV2() {
  const data = useRoadmapData();
  const { jobs, projects, patchJob, addJob, canSeePersonal } = data;
  const header = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    const el = header.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeaderHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Choices are kept between visits.
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
      return { ...DEFAULT_PREFS, ...saved };
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) =>
    setPrefs((p) => {
      const next = { ...p, [key]: value };
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // Only a convenience.
      }
      return next;
    });
  const { mode, left, right, area } = prefs;
  // Tasks has no month: a week of columns instead.
  const span: Span = mode === "tasks" && prefs.span === "month" ? "week" : prefs.span;

  const [today, setToday] = useState(() => toIso(new Date()));
  // anchor = the days on screen; selected = the day in the right-hand panel.
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(new Date());
      setToday(toIso(new Date()));
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);

  const columns = useMemo(() => (span === "month" ? [] : columnDates(anchor, span)), [anchor, span]);
  const cells = useMemo(() => (span === "month" ? monthCells(anchor) : []), [anchor, span]);
  const shown = span === "month" ? (cells.filter(Boolean) as string[]) : columns;
  const from = shown[0] < selected ? shown[0] : selected;
  const to = shown[shown.length - 1] > selected ? shown[shown.length - 1] : selected;

  // Meetings and repeating-job ticks for the days on screen.
  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [ticks, setTicks] = useState<Set<string>>(() => new Set());
  const [calendar, setCalendar] = useState<Calendar>(null);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await roadmapAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/admin/roadmap/planner?from=${from}&to=${to}`, { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as {
        me?: string | null;
        calendar?: Calendar;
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

  const who = prefs.person ?? me ?? "Zander";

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

  const departmentOf = useMemo(() => new Map((projects ?? []).map((p) => [p.name, p.department ?? null])), [projects]);
  const areaOf = useCallback(
    (j: RoadmapJob): Department => (j.department ? jobSpace(j) : projectSpace(j.project, departmentOf.get(j.project ?? "") ?? null)),
    [departmentOf],
  );
  const inArea = useCallback((j: RoadmapJob) => !area || areaOf(j) === area, [area, areaOf]);
  const mine = useMemo(() => (jobs ?? []).filter((j) => j.assignee === who && inArea(j)), [jobs, who, inArea]);
  const dayEvents = useCallback((iso: string) => (calendar === "connected" ? events.filter((e) => eventOn(e, iso)) : []), [calendar, events]);
  const openProjects = useMemo(
    () => (projects ?? []).filter((p) => !isClosedStage(p.stage) && (!area || projectSpace(p.name, p.department ?? null) === area)),
    [projects, area],
  );

  // ── planning moves ────────────────────────────────────────────────────
  const plan = useCallback(
    (job: RoadmapJob, change: { day: string | null; minutes?: number | null }) => {
      void patchJob(job.id, {
        plannedOn: change.day,
        ...(change.minutes !== undefined ? { plannedTime: change.minutes === null ? null : clockOf(change.minutes) } : {}),
        ...(change.minutes != null && !job.planned_minutes ? { plannedMinutes: DEFAULT_MINUTES } : {}),
        ...(change.day && !job.assignee ? { assignee: who } : {}),
      });
    },
    [patchJob, who],
  );
  const setDone = useCallback((job: RoadmapJob, done: boolean) => void patchJob(job.id, { status: done ? "done" : "todo" }), [patchJob]);

  // One drag at a time: which job, where it was grabbed (minutes from its top), how long it is.
  const drag = useRef<{ id: string; grab: number; length: number } | null>(null);
  const [hover, setHover] = useState<Slot | { day: string; minutes: null } | "list" | null>(null);
  const startDrag = useCallback((e: React.DragEvent, job: RoadmapJob, grab = 0) => {
    e.dataTransfer.setData("text/plain", job.id);
    e.dataTransfer.effectAllowed = "move";
    drag.current = { id: job.id, grab, length: job.planned_minutes ?? DEFAULT_MINUTES };
  }, []);
  const dropped = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setHover(null);
      const id = drag.current?.id ?? e.dataTransfer.getData("text/plain");
      drag.current = null;
      return (jobs ?? []).find((j) => j.id === id) ?? null;
    },
    [jobs],
  );

  const [slot, setSlot] = useState<Slot | null>(null);
  const pickSlot = (s: Slot) => {
    setSelected(s.day);
    setSlot(s);
    if (!right) setPref("right", true);
  };
  const selectDay = (iso: string) => {
    setSelected(iso);
    setSlot(null);
  };

  const add = async (project: string, title: string, at: { day: string; minutes?: number | null }) => {
    try {
      window.localStorage.setItem(PROJECT_KEY, project);
    } catch {
      // Only a convenience.
    }
    const job = await addJob(project, title, {
      assignee: who,
      plannedOn: at.day,
      ...(at.minutes != null ? { plannedTime: clockOf(at.minutes), plannedMinutes: DEFAULT_MINUTES } : {}),
    });
    if (job) setSlot(null);
    return job;
  };

  const step = (dir: -1 | 1) => {
    setSlot(null);
    const next = span === "month" ? addMonths(anchor, dir) : addDays(anchor, dir * (span === "3day" ? 3 : 7));
    setAnchor(next);
    setSelected(span === "week" ? addDays(selected, dir * 7) : next);
  };
  const goToday = () => {
    setAnchor(today);
    selectDay(today);
  };
  const title = fmt(span === "month" ? anchor : columns[0], { month: "long", year: "numeric" });

  const gridProps = {
    today,
    now,
    selected,
    who,
    ticks,
    hover,
    setHover,
    drag,
    startDrag,
    dropped,
    plan,
    setDone,
    onTick: tick,
    onSelectDay: selectDay,
    onPickSlot: pickSlot,
    areaOf,
    patchJob,
  };

  return (
    <div className="w-full">
      <StickyPageHeader rootRef={header} title="Projects & Jobs" tabs={<LessonImportTabs />} />
      {data.error ? <p className="mt-3 text-sm font-medium text-rose-600">{data.error}</p> : null}
      <div
        className="mt-4 mb-4 flex min-h-[34rem] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white"
        style={{ height: `calc(100dvh - ${headerHeight + 40}px)` }}
      >
        {/* Toolbar: lists, date, Today | span, area, person | Calendar/Tasks, day panel. */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <IconButton label={left ? "Hide the job list" : "Show the job list"} pressed={left} onClick={() => setPref("left", !left)}>
              <PanelLeft className="h-[18px] w-[18px]" />
            </IconButton>
            <div className="flex items-center gap-1">
              <IconButton label="Back" onClick={() => step(-1)}>
                <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.25} />
              </IconButton>
              <h2 className="min-w-[9.5rem] px-1.5 text-center text-base font-bold text-slate-900">{title}</h2>
              <IconButton label="Forward" onClick={() => step(1)}>
                <ChevronRight className="h-[18px] w-[18px]" strokeWidth={2.25} />
              </IconButton>
            </div>
            <button
              type="button"
              onClick={goToday}
              className="rounded-full bg-slate-900/5 px-3 py-[7px] text-xs font-bold text-slate-600 hover:bg-slate-900/10 hover:text-slate-900"
            >
              Today
            </button>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5">
            <ToolbarSelect
              label="How many days"
              value={span}
              onChange={(v) => setPref("span", v as Span)}
              options={[
                { value: "3day", label: "3 day" },
                { value: "week", label: "Week" },
                ...(mode === "calendar" ? [{ value: "month", label: "Month" }] : []),
              ]}
            />
            <ToolbarSelect
              label="Area"
              value={area}
              onChange={(v) => setPref("area", v as Department | "")}
              options={[{ value: "", label: "All areas" }, ...visibleSpaces(canSeePersonal).map((d) => ({ value: d, label: d }))]}
            />
            <MetaDropdown
              display={
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <OwnerBubble name={who} />
                  {who === me ? `${who} (you)` : who}
                </span>
              }
              options={TEAM_MEMBERS.map((m) => ({
                key: m,
                selected: who === m,
                onSelect: () => setPref("person", m),
                node: (
                  <span className="flex items-center gap-2">
                    <OwnerBubble name={m} />
                    {m}
                  </span>
                ),
              }))}
            />
          </div>
          <div className="flex items-center gap-2.5">
            <div role="tablist" aria-label="Calendar or tasks" className="inline-flex rounded-lg bg-slate-900/5 p-[3px]">
              {(["calendar", "tasks"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setPref("mode", m)}
                  className={`rounded-md px-3.5 py-[6px] text-xs font-bold transition ${mode === m ? "bg-sky-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {m === "calendar" ? "Calendar" : "Tasks"}
                </button>
              ))}
            </div>
            <IconButton label={right ? "Hide the day panel" : "Show the day panel"} pressed={right} onClick={() => setPref("right", !right)}>
              <PanelRight className="h-[18px] w-[18px]" />
            </IconButton>
          </div>
        </div>

        {!jobs ? (
          <p className="px-5 py-10 text-sm text-slate-500">Loading the planner…</p>
        ) : (
          <div
            className="grid min-h-0 flex-1 overflow-hidden"
            style={{ gridTemplateColumns: `${left ? "260px " : ""}minmax(0,1fr)${right ? " 300px" : ""}` }}
          >
            {left ? (
              <JobLists
                jobs={jobs.filter(inArea)}
                who={who}
                projects={openProjects.map((p) => p.name)}
                selected={selected}
                today={today}
                highlighted={hover === "list"}
                onDragOver={(e) => {
                  e.preventDefault();
                  setHover("list");
                }}
                onDrop={(e) => {
                  const job = dropped(e);
                  if (job?.planned_on) plan(job, { day: null });
                }}
                startDrag={startDrag}
                onPlan={(job) => plan(job, { day: selected })}
                onAdd={(project, t) => addJob(project, t, { assignee: who })}
              />
            ) : null}

            <main className="min-h-0 min-w-0 overflow-auto">
              {mode === "tasks" ? (
                <TaskColumns
                  {...gridProps}
                  days={columns}
                  jobs={mine}
                  events={dayEvents}
                  projects={openProjects.map((p) => p.name)}
                  onAdd={(project, t, day) => add(project, t, { day })}
                />
              ) : span === "month" ? (
                <MonthGrid {...gridProps} cells={cells} jobs={mine} events={dayEvents} />
              ) : (
                <TimeGrid {...gridProps} days={columns} jobs={mine} events={dayEvents} slot={slot} />
              )}
            </main>

            {right ? (
              <aside className="flex min-h-0 flex-col border-l border-slate-200/80 bg-white">
                <div className="shrink-0 border-b border-slate-100 px-4 pb-2.5 pt-3.5">
                  <p className="text-[0.72rem] font-bold uppercase tracking-[0.06em] text-slate-400">{mode === "tasks" ? "Timebox" : "Tasks"}</p>
                  <p className="text-[0.95rem] font-bold text-slate-900">{fmt(selected, { weekday: "long", day: "numeric", month: "long" })}</p>
                  {mode === "calendar" ? <DayCount jobs={mine} iso={selected} today={today} ticks={ticks} /> : null}
                </div>
                {mode === "calendar" ? (
                  <>
                    <div className="shrink-0 border-b border-slate-100 px-3.5 py-2.5">
                      <QuickAdd
                        key={`${selected}-${slot?.minutes ?? ""}`}
                        projects={openProjects.map((p) => p.name)}
                        placeholder="Add a task…"
                        slot={slot?.day === selected ? slot.minutes : null}
                        onClearSlot={() => setSlot(null)}
                        autoFocus={slot !== null}
                        onAdd={(project, t) => add(project, t, { day: selected, minutes: slot?.day === selected ? slot.minutes : null })}
                      />
                    </div>
                    <div
                      className="min-h-0 flex-1 overflow-auto px-2 pb-4 pt-2"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setHover({ day: selected, minutes: null });
                      }}
                      onDrop={(e) => {
                        const job = dropped(e);
                        if (job && job.planned_on !== selected) plan(job, { day: selected });
                      }}
                    >
                      <DayList {...gridProps} iso={selected} jobs={mine} events={dayEvents(selected)} showEvents={false} />
                    </div>
                  </>
                ) : (
                  <div className="min-h-0 flex-1 overflow-auto">
                    <TimeGrid {...gridProps} days={[selected]} jobs={mine} events={dayEvents} slot={slot} single />
                  </div>
                )}
              </aside>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

// ── toolbar bits ─────────────────────────────────────────────────────────
function IconButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-slate-900/[0.04] text-slate-900 transition hover:bg-slate-900/[0.08]"
    >
      {children}
    </button>
  );
}

function ToolbarSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-slate-900/10 bg-white py-[7px] pl-2.5 pr-8 text-xs font-semibold text-slate-600 focus:border-sky-400 focus:ring-0"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function DayCount({ jobs, iso, today, ticks }: { jobs: RoadmapJob[]; iso: string; today: string; ticks: Set<string> }) {
  const d = itemsFor(jobs, iso, today);
  const open =
    [...d.timed, ...d.untimed, ...d.overdue].filter((j) => !FINISHED.has(j.status)).length + d.repeating.filter((j) => !ticks.has(`${j.id}|${iso}`)).length;
  return <p className="mt-1.5 text-[0.76rem] font-semibold text-slate-400">{open === 1 ? "1 task" : `${open} tasks`}</p>;
}

// ── shared props for the grids ───────────────────────────────────────────
type GridProps = {
  today: string;
  now: Date;
  selected: string;
  who: string;
  ticks: Set<string>;
  hover: Slot | { day: string; minutes: null } | "list" | null;
  setHover: (h: Slot | { day: string; minutes: null } | "list" | null) => void;
  drag: React.RefObject<{ id: string; grab: number; length: number } | null>;
  startDrag: (e: React.DragEvent, job: RoadmapJob, grab?: number) => void;
  dropped: (e: React.DragEvent) => RoadmapJob | null;
  plan: (job: RoadmapJob, change: { day: string | null; minutes?: number | null }) => void;
  setDone: (job: RoadmapJob, done: boolean) => void;
  onTick: (job: RoadmapJob, iso: string, done: boolean) => void;
  onSelectDay: (iso: string) => void;
  onPickSlot: (s: Slot) => void;
  areaOf: (j: RoadmapJob) => Department;
  patchJob: (id: string, patch: { plannedMinutes?: number | null }) => Promise<void>;
};

// ── the hour grid (Calendar's middle, Tasks' Timebox) ─────────────────────
type Placed = { key: string; start: number; end: number; lane: number; lanes: number } & (
  | { kind: "event"; event: PlannerEvent }
  | { kind: "job"; job: RoadmapJob }
);

/** Side by side where they overlap, like a calendar. */
function layOut(items: Omit<Placed, "lane" | "lanes">[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -1;
  const close = () => {
    const lanes = Math.max(0, ...cluster.map((p) => p.lane)) + 1;
    for (const p of cluster) p.lanes = lanes;
    out.push(...cluster);
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) close();
    const ends: number[] = [];
    for (const p of cluster) ends[p.lane] = Math.max(ends[p.lane] ?? -1, p.end);
    let lane = ends.findIndex((end) => end <= item.start);
    if (lane === -1) lane = ends.length;
    cluster.push({ ...item, lane, lanes: 1 } as Placed);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length) close();
  return out;
}

function TimeGrid({
  days,
  jobs,
  events,
  slot,
  single = false,
  ...g
}: GridProps & { days: string[]; jobs: RoadmapJob[]; events: (iso: string) => PlannerEvent[]; slot: Slot | null; single?: boolean }) {
  const perDay = useMemo(
    () =>
      days.map((iso) => {
        const items = itemsFor(jobs, iso, g.today);
        const evs = events(iso);
        const timed = layOut([
          ...evs.filter((e) => !e.allDay).map((e) => ({ key: `e-${e.id}`, kind: "event" as const, event: e, ...eventMinutes(e, iso) })),
          ...items.timed.map((j) => {
            const start = minutesOfClock(j.planned_time!);
            return { key: `j-${j.id}`, kind: "job" as const, job: j, start, end: Math.min(24 * 60, start + (j.planned_minutes ?? DEFAULT_MINUTES)) };
          }),
        ]);
        return { iso, items, allDayEvents: evs.filter((e) => e.allDay), timed };
      }),
    [days, jobs, events, g.today],
  );

  // 7am to 7pm, stretched to fit anything earlier or later.
  const all = perDay.flatMap((d) => d.timed);
  const startHour = Math.min(7, ...all.map((p) => Math.floor(p.start / 60)));
  const endHour = Math.max(19, ...all.map((p) => Math.ceil(p.end / 60)));
  const top = startHour * 60;
  const height = (endHour - startHour) * PX_PER_HOUR;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);

  // Drag the bottom edge of a job to change how long it is.
  const [resizing, setResizing] = useState<{ id: string; minutes: number } | null>(null);
  const resizeRef = useRef<{ job: RoadmapJob; y: number; base: number; minutes: number } | null>(null);
  useEffect(() => {
    if (!resizing) return;
    const move = (e: PointerEvent) => {
      const r = resizeRef.current;
      if (!r) return;
      r.minutes = Math.max(15, Math.min(720, snap(r.base + (e.clientY - r.y) / PX_PER_MIN)));
      setResizing({ id: r.job.id, minutes: r.minutes });
    };
    const up = () => {
      const r = resizeRef.current;
      resizeRef.current = null;
      setResizing(null);
      if (r && r.minutes !== r.base) void g.patchJob(r.job.id, { plannedMinutes: r.minutes });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // Only when a resize starts or ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resizing === null]);

  const minutesAt = (e: React.MouseEvent | React.DragEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return top + (e.clientY - rect.top) / PX_PER_MIN;
  };
  const nowMinutes = g.now.getHours() * 60 + g.now.getMinutes();
  const gutter = single ? "3.25rem" : "4.5rem";

  // Open scrolled to an hour before now (or 8am), like a calendar app.
  const hoursRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    const el = hoursRef.current;
    if (!el || scrolled.current) return;
    scrolled.current = true;
    let box: HTMLElement | null = el.parentElement;
    while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    const target = days.includes(g.today) ? Math.max(top, nowMinutes - 60) : 8 * 60;
    if (box) box.scrollTop = Math.max(0, (target - top) * PX_PER_MIN);
  }, [days, g.today, nowMinutes, top]);

  return (
    <div className={single ? "" : `px-2.5 pb-5 ${days.length > 3 ? "min-w-[640px]" : ""}`}>
      {/* Day heads and the all-day row stay put while the hours scroll. */}
      <div className="sticky top-0 z-20 bg-white">
        {!single ? (
          <div className="grid" style={{ gridTemplateColumns: `${gutter} repeat(${days.length}, minmax(0, 1fr))` }}>
            <div />
            {days.map((iso) => {
              const isToday = iso === g.today;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => g.onSelectDay(iso)}
                  className={`flex flex-col items-center gap-0.5 border-b border-r border-slate-900/[0.06] px-1.5 py-2 ${iso === g.selected ? "bg-sky-50" : "hover:bg-slate-50"}`}
                >
                  <span className="text-[0.68rem] font-bold uppercase text-slate-400">{fmt(iso, { weekday: "short" })}</span>
                  <span
                    className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[0.95rem] font-bold ${isToday ? "bg-sky-600 text-white" : "text-slate-900"}`}
                  >
                    {dateOf(iso).getDate()}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="grid border-b border-slate-900/[0.06]" style={{ gridTemplateColumns: `${gutter} repeat(${days.length}, minmax(0, 1fr))` }}>
          <div className="pr-1.5 pt-2.5 text-right text-[0.62rem] font-bold uppercase tracking-[0.08em] text-slate-400">Any time</div>
          {perDay.map(({ iso, items, allDayEvents }) => {
            const over = g.hover && g.hover !== "list" && g.hover.day === iso && g.hover.minutes === null;
            return (
              <div
                key={iso}
                onDragOver={(e) => {
                  e.preventDefault();
                  g.setHover({ day: iso, minutes: null });
                }}
                onDrop={(e) => {
                  const job = g.dropped(e);
                  if (job && (job.planned_on !== iso || job.planned_time)) g.plan(job, { day: iso, minutes: null });
                }}
                className={`flex min-h-10 min-w-0 flex-col gap-1 border-r border-slate-900/[0.05] p-1 ${over ? "bg-sky-50" : ""}`}
              >
                {allDayEvents.map((e) => (
                  <EventChip key={e.id} event={e} />
                ))}
                {items.overdue.map((j) => (
                  <JobChip key={j.id} job={j} late g={g} />
                ))}
                {items.repeating.map((j) => (
                  <JobChip key={j.id} job={j} g={g} repeatDay={iso} />
                ))}
                {items.untimed.map((j) => (
                  <JobChip key={j.id} job={j} g={g} />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <div ref={hoursRef} className="grid" style={{ gridTemplateColumns: `${gutter} repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="relative border-r border-slate-900/[0.06]" style={{ height }}>
          {hours.map((h, i) => (
            <span
              key={h}
              className={`absolute right-1.5 inline-flex items-baseline gap-[3px] whitespace-nowrap ${i === 0 ? "" : "-translate-y-1/2"}`}
              style={{ top: (h - startHour) * PX_PER_HOUR }}
            >
              <span className="text-[0.92rem] font-semibold tabular-nums leading-none text-slate-500">{h % 12 || 12}</span>
              <span className="text-[0.58rem] font-bold leading-none text-slate-400">{h < 12 ? "am" : "pm"}</span>
            </span>
          ))}
        </div>
        {perDay.map(({ iso, timed }) => {
          const over = g.hover && g.hover !== "list" && g.hover.day === iso && g.hover.minutes !== null ? g.hover : null;
          const pickedHere = slot && slot.day === iso ? slot : null;
          return (
            <div
              key={iso}
              role="presentation"
              className="relative cursor-pointer border-r border-slate-900/[0.05]"
              style={{
                height,
                backgroundImage:
                  "repeating-linear-gradient(to bottom, transparent 0, transparent 31.5px, rgba(23,24,26,0.07) 31.5px, rgba(23,24,26,0.07) 32.5px, transparent 32.5px, transparent 64px), repeating-linear-gradient(to bottom, rgba(23,24,26,0.11) 0, rgba(23,24,26,0.11) 1px, transparent 1px, transparent 64px)",
              }}
              onClick={(e) => g.onPickSlot({ day: iso, minutes: Math.min(23 * 60 + 45, Math.floor(minutesAt(e) / 15) * 15) })}
              onDragOver={(e) => {
                e.preventDefault();
                const m = snap(minutesAt(e) - (g.drag.current?.grab ?? 0));
                if (!over || over.minutes !== m) g.setHover({ day: iso, minutes: m });
              }}
              onDrop={(e) => {
                const grab = g.drag.current?.grab ?? 0;
                const m = Math.max(0, snap(minutesAt(e) - grab));
                const job = g.dropped(e);
                if (job) g.plan(job, { day: iso, minutes: m });
              }}
            >
              {iso === g.today && nowMinutes >= top && nowMinutes <= endHour * 60 ? (
                <div className="pointer-events-none absolute inset-x-0 z-[3] flex items-center" style={{ top: (nowMinutes - top) * PX_PER_MIN }}>
                  <span className="-ml-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                  <span className="h-0.5 flex-1 bg-red-500" />
                </div>
              ) : null}
              {pickedHere ? (
                <div
                  className="pointer-events-none absolute inset-x-1.5 z-[2] rounded-[5px] border border-dashed border-sky-500 bg-sky-50/70 px-2 py-1 text-[0.68rem] font-semibold text-sky-800"
                  style={{ top: (pickedHere.minutes - top) * PX_PER_MIN, height: DEFAULT_MINUTES * PX_PER_MIN }}
                >
                  {timeLabel(pickedHere.minutes)} new task
                </div>
              ) : null}
              {over ? (
                <div
                  className="pointer-events-none absolute inset-x-1.5 z-[4] rounded-[5px] border-2 border-dashed border-sky-500 bg-sky-100/60 px-2 py-0.5 text-[0.68rem] font-bold text-sky-800"
                  style={{ top: (over.minutes - top) * PX_PER_MIN, height: (g.drag.current?.length ?? DEFAULT_MINUTES) * PX_PER_MIN }}
                >
                  {timeLabel(over.minutes)}
                </div>
              ) : null}
              {timed.map((p) => {
                const length = p.kind === "job" && resizing?.id === p.job.id ? resizing.minutes : p.end - p.start;
                const style: React.CSSProperties = {
                  top: (p.start - top) * PX_PER_MIN + 1,
                  height: Math.max(18, length * PX_PER_MIN - 2),
                  left: `calc(${(p.lane / p.lanes) * 100}% + ${p.lane ? 2 : 6}px)`,
                  width: `calc(${100 / p.lanes}% - ${p.lanes > 1 ? 8 : 12}px)`,
                };
                const compact = length * PX_PER_MIN < 40;
                return p.kind === "event" ? (
                  <EventBlock key={p.key} event={p.event} start={p.start} end={p.end} style={style} compact={compact} />
                ) : (
                  <JobBlock
                    key={p.key}
                    job={p.job}
                    start={p.start}
                    length={length}
                    style={style}
                    compact={compact}
                    colour={AREA_BLOCK[g.areaOf(p.job)]}
                    g={g}
                    onResizeStart={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const base = p.end - p.start;
                      resizeRef.current = { job: p.job, y: e.clientY, base, minutes: base };
                      setResizing({ id: p.job.id, minutes: base });
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventBlock({ event, start, end, style, compact }: { event: PlannerEvent; start: number; end: number; style: React.CSSProperties; compact: boolean }) {
  return (
    <a
      href={event.link ?? undefined}
      target="_blank"
      rel="noreferrer"
      title={`${event.title}, ${timeLabel(start)} to ${timeLabel(end)}`}
      onClick={(e) => e.stopPropagation()}
      draggable={false}
      style={style}
      className={`absolute z-[1] flex overflow-hidden rounded-[5px] bg-sky-100 text-sky-950 hover:bg-sky-200/70 ${compact ? "items-center px-2" : "flex-col gap-0.5 px-2 py-1.5"}`}
    >
      {compact ? (
        <span className="truncate text-[0.72rem] leading-tight">
          <span className="font-bold">{event.title}</span>, {timeLabel(start)}
        </span>
      ) : (
        <>
          <span className="line-clamp-2 text-[0.74rem] font-bold leading-tight">{event.title}</span>
          <span className="text-[0.64rem] font-semibold text-sky-800">
            {timeLabel(start)} – {timeLabel(end)}
          </span>
        </>
      )}
    </a>
  );
}

function JobBlock({
  job,
  start,
  length,
  style,
  compact,
  colour,
  g,
  onResizeStart,
}: {
  job: RoadmapJob;
  start: number;
  length: number;
  style: React.CSSProperties;
  compact: boolean;
  colour: string;
  g: GridProps;
  onResizeStart: (e: React.PointerEvent) => void;
}) {
  const done = FINISHED.has(job.status);
  return (
    <div
      draggable
      onDragStart={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        g.startDrag(e, job, snap((e.clientY - rect.top) / PX_PER_MIN));
      }}
      onClick={(e) => e.stopPropagation()}
      style={{ ...style, background: colour }}
      className={`group absolute z-[1] cursor-grab overflow-hidden rounded-[5px] text-white active:cursor-grabbing ${done ? "opacity-55" : ""}`}
    >
      <div className={`flex h-full ${compact ? "items-center gap-1.5 px-1.5" : "items-start gap-1.5 px-1.5 py-1.5"}`}>
        <DoneCircle done={done} onToggle={() => g.setDone(job, !done)} light />
        <Link href={`/admin/roadmap/jobs/${job.job_number}`} draggable={false} className="min-w-0 flex-1">
          {compact ? (
            <span className="block truncate text-[0.72rem] leading-tight">
              <span className={`font-bold ${done ? "line-through" : ""}`}>{job.title}</span>, {timeLabel(start)}
            </span>
          ) : (
            <>
              <span className={`line-clamp-2 text-[0.74rem] font-bold leading-tight ${done ? "line-through" : ""}`}>{job.title}</span>
              <span className="block text-[0.64rem] font-semibold text-white/90">
                {timeLabel(start)} – {timeLabel(start + length)}
              </span>
            </>
          )}
        </Link>
      </div>
      <span
        role="presentation"
        draggable={false}
        onPointerDown={onResizeStart}
        title="Drag to make it longer or shorter"
        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100"
      >
        <span className="mx-auto mt-[3px] block h-[3px] w-6 rounded-full bg-white/70" />
      </span>
    </div>
  );
}

function EventChip({ event }: { event: PlannerEvent }) {
  return (
    <a
      href={event.link ?? undefined}
      target="_blank"
      rel="noreferrer"
      title={event.title}
      onClick={(e) => e.stopPropagation()}
      className="truncate rounded-[5px] bg-sky-100 px-1.5 py-1 text-[0.7rem] font-semibold text-sky-950 hover:bg-sky-200/70"
    >
      {event.title}
    </a>
  );
}

/** A job with no time yet, in the Any time row: drag it onto an hour. */
function JobChip({ job, g, late = false, repeatDay }: { job: RoadmapJob; g: GridProps; late?: boolean; repeatDay?: string }) {
  const done = repeatDay ? g.ticks.has(`${job.id}|${repeatDay}`) : FINISHED.has(job.status);
  return (
    <div
      draggable={!repeatDay}
      onDragStart={(e) => g.startDrag(e, job)}
      className={`group flex min-w-0 items-center gap-1.5 rounded-[5px] border px-1.5 py-1 ${
        late ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white"
      } ${repeatDay ? "" : "cursor-grab active:cursor-grabbing"}`}
    >
      <DoneCircle done={done} onToggle={() => (repeatDay ? g.onTick(job, repeatDay, !done) : g.setDone(job, !done))} />
      {repeatDay ? <Repeat className="h-3 w-3 shrink-0 text-slate-400" aria-label={recurrenceLabel(job.recurrence) ?? "Repeats"} /> : null}
      <Link
        href={`/admin/roadmap/jobs/${job.job_number}`}
        draggable={false}
        title={late ? `Planned ${fmt(job.planned_on!, { day: "numeric", month: "short" })}: not done yet` : job.title}
        className={`min-w-0 flex-1 truncate text-[0.72rem] font-semibold ${done ? "text-slate-400 line-through" : late ? "text-rose-700" : "text-slate-800 hover:text-[#0c5290]"}`}
      >
        {job.title}
      </Link>
    </div>
  );
}

function DoneCircle({ done, onToggle, light = false }: { done: boolean; onToggle: () => void; light?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      title={done ? "Done. Click to reopen" : "Mark done"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
        light
          ? done
            ? "border-white bg-white text-slate-700"
            : "border-white/80 hover:bg-white/25"
          : done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-slate-300 hover:border-emerald-500"
      }`}
    >
      {done ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : null}
    </button>
  );
}

// ── month ────────────────────────────────────────────────────────────────
function MonthGrid({ cells, jobs, events, ...g }: GridProps & { cells: (string | null)[]; jobs: RoadmapJob[]; events: (iso: string) => PlannerEvent[] }) {
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <div className="min-h-full pb-6 pt-3">
      <div className="mb-2 grid grid-cols-7">
        {weekdays.map((d) => (
          <span key={d} className="text-center text-[0.72rem] font-bold uppercase text-slate-400">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 border-t border-slate-900/[0.06]">
        {cells.map((iso, i) => {
          if (!iso) return <div key={`pad-${i}`} className="min-h-28 border-b border-r border-slate-900/[0.06] bg-slate-50/50 [&:nth-child(7n)]:border-r-0" />;
          const items = itemsFor(jobs, iso, g.today);
          const evs = events(iso);
          const chips = [
            ...evs.map((e) => ({ key: e.id, time: e.allDay ? null : eventMinutes(e, iso).start, title: e.title, tone: "bg-sky-100 text-sky-950", timeTone: "text-sky-800" })),
            ...[...items.timed, ...items.untimed].map((j) => ({
              key: j.id,
              time: j.planned_time ? minutesOfClock(j.planned_time) : null,
              title: j.title,
              tone: FINISHED.has(j.status) ? "bg-slate-100 text-slate-400 line-through" : "bg-slate-100 text-slate-900",
              timeTone: "text-slate-600",
            })),
          ].sort((a, b) => (a.time ?? -1) - (b.time ?? -1));
          const over = g.hover && g.hover !== "list" && g.hover.day === iso;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => g.onSelectDay(iso)}
              onDragOver={(e) => {
                e.preventDefault();
                g.setHover({ day: iso, minutes: null });
              }}
              onDrop={(e) => {
                const job = g.dropped(e);
                if (job && job.planned_on !== iso) g.plan(job, { day: iso });
              }}
              className={`flex min-h-28 flex-col overflow-hidden border-b border-r border-slate-900/[0.06] text-left [&:nth-child(7n)]:border-r-0 ${
                over ? "bg-sky-50" : iso === g.selected ? "bg-sky-50/60 shadow-[inset_0_0_0_1px_rgba(2,132,199,0.4)]" : "bg-white hover:bg-slate-50"
              }`}
            >
              <span className="flex min-h-7 px-2 pb-1 pt-1.5">
                <span
                  className={`text-[0.82rem] font-bold leading-none ${iso === g.today ? "-ml-1 -mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-white" : "text-slate-900"}`}
                >
                  {dateOf(iso).getDate()}
                </span>
              </span>
              <span className="flex min-h-0 flex-1 flex-col gap-1 px-1.5 pb-2">
                {chips.slice(0, 3).map((c) => (
                  <span key={c.key} className={`flex items-baseline gap-1.5 overflow-hidden rounded-md px-1.5 py-[3px] text-[0.68rem] leading-tight ${c.tone}`}>
                    {c.time !== null ? <span className={`shrink-0 font-bold ${c.timeTone}`}>{timeLabel(c.time)}</span> : null}
                    <span className="min-w-0 truncate font-semibold">{c.title}</span>
                  </span>
                ))}
                {chips.length > 3 ? <span className="text-[0.68rem] font-semibold text-slate-400">{chips.length - 3} more</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Tasks mode: a column of jobs per day ─────────────────────────────────
function TaskColumns({
  days,
  jobs,
  events,
  projects,
  onAdd,
  ...g
}: GridProps & {
  days: string[];
  jobs: RoadmapJob[];
  events: (iso: string) => PlannerEvent[];
  projects: string[];
  onAdd: (project: string, title: string, day: string) => Promise<RoadmapJob | null>;
}) {
  // A week is wider than the space: start with today's column at the left.
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = wrap.current;
    const box = el?.parentElement;
    const todayCol = el?.querySelector<HTMLElement>("[data-today]");
    if (box && todayCol) box.scrollLeft += todayCol.getBoundingClientRect().left - box.getBoundingClientRect().left;
  }, [days]);
  return (
    <div ref={wrap} className="grid min-h-full" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(220px, 1fr))` }}>
      {days.map((iso) => {
        const over = g.hover && g.hover !== "list" && g.hover.day === iso;
        return (
          <section
            key={iso}
            data-today={iso === g.today ? "" : undefined}
            onDragOver={(e) => {
              e.preventDefault();
              g.setHover({ day: iso, minutes: null });
            }}
            onDrop={(e) => {
              const job = g.dropped(e);
              if (job && job.planned_on !== iso) g.plan(job, { day: iso });
            }}
            className={`flex min-h-full flex-col border-r border-slate-900/[0.06] ${over ? "bg-sky-50" : iso === g.selected ? "bg-sky-50/40" : ""}`}
          >
            <button
              type="button"
              onClick={() => g.onSelectDay(iso)}
              className="flex w-full flex-col items-start gap-0.5 border-b border-slate-900/[0.06] px-3.5 pb-2.5 pt-3.5 text-left"
            >
              <span className={`text-[0.86rem] font-bold ${iso === g.today ? "text-sky-700" : "text-slate-900"}`}>
                {iso === g.today ? "Today" : fmt(iso, { weekday: "long" })}
                <span className="ml-1.5 font-semibold text-slate-400">{fmt(iso, { day: "numeric", month: "short" })}</span>
              </span>
              <DayCountInline jobs={jobs} iso={iso} today={g.today} ticks={g.ticks} />
            </button>
            <div className="min-h-0 flex-1 px-2 pb-4 pt-2">
              <DayList {...g} iso={iso} jobs={jobs} events={events(iso)} showEvents />
              <div className="mt-1 px-1">
                <QuickAdd projects={projects} placeholder="Add a task…" collapsed onAdd={(p, t) => onAdd(p, t, iso)} />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DayCountInline({ jobs, iso, today, ticks }: { jobs: RoadmapJob[]; iso: string; today: string; ticks: Set<string> }) {
  const d = itemsFor(jobs, iso, today);
  const open =
    [...d.timed, ...d.untimed, ...d.overdue].filter((j) => !FINISHED.has(j.status)).length + d.repeating.filter((j) => !ticks.has(`${j.id}|${iso}`)).length;
  return <span className="text-[0.72rem] font-semibold text-slate-400">{open === 1 ? "1 task" : `${open} tasks`}</span>;
}

/** A day as a list: late ones, then by time, then any time, then repeating. */
function DayList({ iso, jobs, events, showEvents, ...g }: GridProps & { iso: string; jobs: RoadmapJob[]; events: PlannerEvent[]; showEvents: boolean }) {
  const d = itemsFor(jobs, iso, g.today);
  const meetings = showEvents ? events : [];
  if (!meetings.length && !d.overdue.length && !d.timed.length && !d.untimed.length && !d.repeating.length) {
    return <p className="px-2 py-6 text-center text-[0.8rem] text-slate-400">No tasks for this day.</p>;
  }
  return (
    <ul className="space-y-0.5">
      {meetings.map((e) => (
        <li key={e.id}>
          <a
            href={e.link ?? undefined}
            target="_blank"
            rel="noreferrer"
            className="flex items-baseline gap-2 rounded-md bg-sky-50 px-2 py-1.5 text-[0.8rem] text-sky-950 hover:bg-sky-100"
          >
            <span className="w-10 shrink-0 text-[0.7rem] font-bold tabular-nums text-sky-800">{e.allDay ? "All day" : timeLabel(eventMinutes(e, iso).start)}</span>
            <span className="min-w-0 truncate font-semibold">{e.title}</span>
          </a>
        </li>
      ))}
      {d.overdue.map((j) => (
        <DayRow key={j.id} job={j} g={g} note={`Planned ${fmt(j.planned_on!, { day: "numeric", month: "short" })}`} late />
      ))}
      {d.timed.map((j) => (
        <DayRow key={j.id} job={j} g={g} time={minutesOfClock(j.planned_time!)} />
      ))}
      {d.untimed.map((j) => (
        <DayRow key={j.id} job={j} g={g} />
      ))}
      {d.repeating.map((j) => (
        <DayRow key={j.id} job={j} g={g} repeatDay={iso} note={recurrenceLabel(j.recurrence) ?? undefined} />
      ))}
    </ul>
  );
}

function DayRow({ job, g, time, note, late = false, repeatDay }: { job: RoadmapJob; g: GridProps; time?: number; note?: string; late?: boolean; repeatDay?: string }) {
  const done = repeatDay ? g.ticks.has(`${job.id}|${repeatDay}`) : FINISHED.has(job.status);
  return (
    <li
      draggable={!repeatDay}
      onDragStart={(e) => g.startDrag(e, job)}
      className={`group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 ${repeatDay ? "" : "cursor-grab active:cursor-grabbing"}`}
    >
      <span className="mt-[3px]">
        <DoneCircle done={done} onToggle={() => (repeatDay ? g.onTick(job, repeatDay, !done) : g.setDone(job, !done))} />
      </span>
      <Link href={`/admin/roadmap/jobs/${job.job_number}`} draggable={false} className="min-w-0 flex-1">
        <span className={`line-clamp-2 text-[0.84rem] ${done ? "text-slate-400 line-through" : "text-slate-800 group-hover:text-[#0c5290]"}`}>{job.title}</span>
        <span className={`flex items-center gap-1 truncate text-[0.7rem] ${late ? "text-rose-600" : "text-slate-400"}`}>
          {time !== undefined ? <span className="font-bold text-slate-600">{timeLabel(time)}</span> : null}
          {repeatDay ? <Repeat className="h-3 w-3 shrink-0" aria-hidden /> : null}
          {note ? <span>{note}</span> : null}
          <span className="truncate">{(time !== undefined || note ? "· " : "") + (job.project ?? `#${job.job_number}`)}</span>
        </span>
      </Link>
      {!repeatDay ? (
        <button
          type="button"
          onClick={() => g.plan(job, { day: null })}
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

// ── left: the lists (My jobs, Everyone's, Projects → a project's jobs) ────
type ListPanel = "mine" | "everyone" | "projects";

function JobLists({
  jobs,
  who,
  projects,
  selected,
  today,
  highlighted,
  onDragOver,
  onDrop,
  startDrag,
  onPlan,
  onAdd,
}: {
  jobs: RoadmapJob[];
  who: string;
  projects: string[];
  selected: string;
  today: string;
  highlighted: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  startDrag: (e: React.DragEvent, job: RoadmapJob) => void;
  onPlan: (job: RoadmapJob) => void;
  onAdd: (project: string, title: string) => Promise<RoadmapJob | null>;
}) {
  const [panel, setPanel] = useState<ListPanel>("mine");
  const [project, setProject] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useDismiss(menu, () => setMenu(false));
  const [query, setQuery] = useState("");

  const toPlan = jobs.filter((j) => OPEN.has(j.status) && !j.planned_on && !j.recurrence);
  const sorted = (list: RoadmapJob[]) =>
    [...list].sort(
      (a, b) => Number(b.urgent) - Number(a.urgent) || SIDEBAR_ORDER.indexOf(a.status) - SIDEBAR_ORDER.indexOf(b.status) || a.sort_order - b.sort_order,
    );
  const q = query.trim().toLowerCase();
  const matches = (j: RoadmapJob) => !q || j.title.toLowerCase().includes(q) || String(j.job_number) === q.replace("#", "") || (j.project ?? "").toLowerCase().includes(q);

  const labels: Record<ListPanel, string> = { mine: who === "Zander" ? "My jobs" : `${who}'s jobs`, everyone: "Everyone's jobs", projects: "Projects" };
  const planLabel = selected === today ? "Today" : fmt(selected, { weekday: "short" });

  let body: React.ReactNode;
  if (panel === "projects" && !project) {
    const counts = new Map<string, number>();
    for (const j of toPlan) if (j.project) counts.set(j.project, (counts.get(j.project) ?? 0) + 1);
    const list = projects.filter((p) => !q || p.toLowerCase().includes(q));
    body = (
      <ul className="space-y-0.5">
        {list.map((p) => (
          <li key={p}>
            <button type="button" onClick={() => setProject(p)} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-50">
              <span className="min-w-0 flex-1 truncate text-[0.84rem] font-semibold text-slate-800">{p}</span>
              <span className="text-[0.72rem] tabular-nums text-slate-400">{counts.get(p) ?? 0}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    );
  } else {
    const pool = panel === "mine" ? toPlan.filter((j) => j.assignee === who) : panel === "everyone" ? toPlan : toPlan.filter((j) => j.project === project);
    const list = sorted(pool.filter(matches));
    const shown = list.slice(0, 100);
    body = (
      <ul className="space-y-0.5">
        {shown.map((j) => (
          <li
            key={j.id}
            draggable
            onDragStart={(e) => startDrag(e, j)}
            className="group flex cursor-grab items-start gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 active:cursor-grabbing"
          >
            <span className="mt-[3px]">
              <StatusIcon status={j.status} />
            </span>
            <Link href={`/admin/roadmap/jobs/${j.job_number}`} draggable={false} className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[0.84rem] text-slate-800 group-hover:text-[#0c5290]">{j.title}</span>
              <span className="block truncate text-[0.7rem] text-slate-400">
                #{j.job_number}
                {panel !== "projects" && j.project ? ` · ${j.project}` : ""}
              </span>
            </Link>
            {panel !== "mine" && j.assignee ? <OwnerBubble name={j.assignee} /> : null}
            <button
              type="button"
              onClick={() => onPlan(j)}
              title={`Plan for ${fmt(selected, { weekday: "long", day: "numeric", month: "short" })}`}
              className="shrink-0 rounded px-1.5 py-0.5 text-[0.7rem] font-semibold text-sky-700 opacity-0 transition hover:bg-sky-50 focus-visible:opacity-100 group-hover:opacity-100"
            >
              {planLabel}
            </button>
          </li>
        ))}
        {!shown.length ? (
          <li className="px-2 py-6 text-center text-[0.8rem] text-slate-400">
            {panel === "mine" ? `Nothing to plan for ${who}. Try Everyone's jobs, or give jobs an owner.` : "Nothing to plan here."}
          </li>
        ) : null}
        {list.length > shown.length ? <li className="px-2 py-2 text-[0.7rem] text-slate-400">{list.length - shown.length} more: search to find them.</li> : null}
      </ul>
    );
  }

  return (
    <aside
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`flex min-h-0 flex-col border-r border-slate-200/80 ${highlighted ? "bg-sky-50/60" : "bg-white"}`}
    >
      <div className="shrink-0 border-b border-slate-100 px-4 pb-2.5 pt-3.5">
        {panel === "projects" && project ? (
          <button type="button" onClick={() => setProject(null)} className="inline-flex items-center gap-1 text-[0.84rem] font-bold text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Projects
          </button>
        ) : (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-expanded={menu}
              onClick={() => setMenu((o) => !o)}
              className="inline-flex items-center gap-2 text-[0.95rem] font-bold text-slate-900"
            >
              {labels[panel]}
              <ChevronDown className="h-4 w-4" strokeWidth={2.25} aria-hidden />
            </button>
            {menu ? (
              <div role="menu" className="absolute left-0 top-[calc(100%+6px)] z-30 min-w-[180px] rounded-lg border border-slate-900/[0.08] bg-white p-1.5 shadow-[0_10px_30px_rgba(17,18,20,0.1)]">
                {(Object.keys(labels) as ListPanel[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPanel(p);
                      setProject(null);
                      setMenu(false);
                    }}
                    className={`block w-full rounded-md px-2.5 py-2 text-left text-[0.84rem] font-semibold ${panel === p ? "bg-slate-900/5 text-slate-900" : "text-slate-600 hover:bg-slate-900/5 hover:text-slate-900"}`}
                  >
                    {labels[p]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}
        {panel === "projects" && project ? <p className="mt-1 truncate text-[0.95rem] font-bold text-slate-900">{project}</p> : null}
      </div>
      <div className="shrink-0 border-b border-slate-100 px-3.5 py-2.5">
        {panel === "projects" && project ? (
          <QuickAdd key={project} projects={[project]} fixedProject placeholder="Add a job" onAdd={(p, t) => onAdd(p, t)} />
        ) : (
          <label className="flex items-center gap-2 rounded-lg border border-slate-900/10 px-2.5 py-[7px] focus-within:border-sky-400">
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={panel === "projects" ? "Find a project" : "Find a job"}
              className="w-full border-0 bg-transparent p-0 text-[0.84rem] focus:outline-none focus:ring-0"
            />
          </label>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-4 pt-2">{body}</div>
    </aside>
  );
}

// ── quick add ────────────────────────────────────────────────────────────
function QuickAdd({
  projects,
  placeholder,
  slot = null,
  onClearSlot,
  autoFocus = false,
  collapsed = false,
  fixedProject = false,
  onAdd,
}: {
  projects: string[];
  placeholder: string;
  slot?: number | null;
  onClearSlot?: () => void;
  autoFocus?: boolean;
  /** Starts as a "+ Add a task" link (Tasks columns). */
  collapsed?: boolean;
  /** Always into the one project given (a project's own list). */
  fixedProject?: boolean;
  onAdd: (project: string, title: string) => Promise<RoadmapJob | null>;
}) {
  const [open, setOpen] = useState(!collapsed);
  const [title, setTitle] = useState("");
  const [project, setProject] = useState(() => {
    try {
      return window.localStorage.getItem(PROJECT_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [failed, setFailed] = useState(false);
  const chosen = fixedProject
    ? projects[0]
    : projects.includes(project)
      ? project
      : projects.includes("Product improvements")
        ? "Product improvements"
        : (projects[0] ?? "");
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[0.8rem] text-slate-400 hover:text-slate-700">
        <Plus className="h-3.5 w-3.5" aria-hidden />
        {placeholder.replace("…", "")}
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const t = title.trim();
        if (!t || !chosen) return;
        setTitle("");
        setFailed(!(await onAdd(chosen, t)));
      }}
    >
      <div className="flex items-center gap-2 rounded-lg border border-slate-900/10 px-2.5 py-[7px] focus-within:border-sky-400">
        <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
        <input
          autoFocus={autoFocus || collapsed}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              if (collapsed) setOpen(false);
              onClearSlot?.();
            }
          }}
          placeholder={placeholder}
          className="w-full border-0 bg-transparent p-0 text-[0.84rem] focus:outline-none focus:ring-0"
        />
        {slot !== null ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-100 py-0.5 pl-2 pr-1 text-[0.7rem] font-bold text-sky-800">
            {timeLabel(slot)}
            <button type="button" aria-label="No time" onClick={onClearSlot} className="rounded-full p-0.5 hover:bg-sky-200">
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ) : null}
      </div>
      {!fixedProject ? (
        <select
          value={chosen}
          onChange={(e) => setProject(e.target.value)}
          aria-label="Project"
          className="mt-1.5 w-full rounded-md border border-slate-900/10 bg-white py-1 pl-2 pr-7 text-[0.72rem] text-slate-600 focus:border-sky-400 focus:ring-0"
        >
          {projects.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      ) : null}
      {failed ? <p className="mt-1 text-[0.72rem] text-rose-600">That didn&apos;t save. Try again.</p> : null}
    </form>
  );
}
