"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlignLeft, CalendarRange, ChevronDown, GripVertical, Loader2, Lock, Plus } from "lucide-react";
import { AddJobComposer, JobMetaBadges, JobNumber, QuickWinIcon, TotalBadge, UrgentFlag, areaMeta } from "./RoadmapJobsBoard";
import {
  PROJECT_EASE_LEVELS,
  PERSONAL_DEPARTMENT,
  PROJECT_LIST_ORDER,
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABEL,
  PROJECT_STAGE_META,
  PROJECT_STAGES,
  isClosedStage,
  type ProjectPriority,
  type ProjectStage,
  healthOf,
  type RoadmapProject,
  type RoadmapProjectUpdate,
} from "@/lib/roadmap/projectTypes";
import { ROADMAP_AREAS, ROADMAP_EASE_LEVELS, ROADMAP_IMPACT_LEVELS, type RoadmapJob, type RoadmapStatus } from "@/lib/roadmap/types";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";
import { HealthChip } from "./roadmapHealth";
import { ProjectIcon } from "./roadmapIcons";
import { PriorityDropdown, PriorityIcon } from "./ProjectPriority";
import { Caret, JobStatusMenu, MetaDropdown, ScoreBarsPair, ScoreDropdown, StatusIcon, useDismiss } from "./roadmapUi";
import { SPACE_TAG, projectSpace, visibleSpaces, type RoadmapSpace } from "./spaces";

/**
 * Projects view: one row per project, in the List view's look (sticky column
 * headings, big group headings, coloured score pills). A loose 12-week
 * timeline on top; Now, Next, Later and Parked below; where each project sits
 * on impact and ease at the foot. The goal opens under a row, not in it.
 */

/** Which piece the Projects tab shows: the table, the impact and ease grid, or the 12-week timeline. */
export type ProjectsShow = "list" | "board" | "graph" | "timeline";

/** "Show closed projects" (Filter menu): Done projects closed within this window. */
export type ClosedWindow = "all" | "week" | "month" | "quarter" | "year" | "none";
export const CLOSED_OPTIONS: { key: ClosedWindow; label: string; days: number | null }[] = [
  { key: "all", label: "All", days: null },
  { key: "week", label: "Past week", days: 7 },
  { key: "month", label: "Past month", days: 30 },
  { key: "quarter", label: "Past 3 months", days: 91 },
  { key: "year", label: "Past 12 months", days: 365 },
  { key: "none", label: "None", days: 0 },
];

/** How the List view is grouped (the Area | Status | Priority switch). Area is the default. */
export type ProjectsGroup = "department" | "status" | "priority";
export const PROJECT_GROUP_OPTIONS: { key: ProjectsGroup; label: string }[] = [
  { key: "department", label: "Area" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
];
/** Urgent first, No priority last. */
const PRIORITY_GROUPS: (ProjectPriority | null)[] = [...PROJECT_PRIORITIES, null];

type Props = {
  show: ProjectsShow;
  /** Departments ticked in the Filter menu: only their projects show (all when none ticked). */
  departments: RoadmapSpace[];
  closed: ClosedWindow;
  group: ProjectsGroup;
  /** Only Zander: whether to show the Personal department (the API already leaves it out for others). */
  canSeePersonal: boolean;
  jobs: RoadmapJob[];
  /** Change a job's status, impact or ease from an open project row. */
  onPatchJob: (id: string, patch: { status?: RoadmapStatus; impact?: number | null; ease?: number | null }) => void;
  /** A project's open jobs in the order they were dragged to. */
  onReorderJobs: (ordered: RoadmapJob[]) => void;
  /** A new To do job at the foot of an open project row. Null if it didn't save. */
  onAddJob: (project: string, title: string, area: string, sortOrder: number) => Promise<RoadmapJob | null>;
  authHeaders: () => Promise<Record<string, string> | null>;
  onOpenProject: (name: string) => void;
  /** Height of the sticky page header, so the column headings stick under it. */
  stickyTop: number;
};

type Row = RoadmapProject & { saved: boolean };

const DAY = 86_400_000;
const WEEKS = 12;

/** Each status in the colour of its circle (see StageIcon): Completed green, Canceled grey. */
export const STAGE_TONE: Record<ProjectStage, { dot: string; bar: string; pill: string; chip: string }> = {
  backlog: { dot: "bg-orange-400", bar: "bg-orange-300", pill: "bg-orange-50 text-orange-800", chip: "bg-orange-50 text-orange-900" },
  next: { dot: "bg-slate-400", bar: "bg-slate-400", pill: "bg-slate-100 text-slate-700", chip: "bg-slate-100 text-slate-800" },
  now: { dot: "bg-amber-500", bar: "bg-amber-400", pill: "bg-amber-50 text-amber-800", chip: "bg-amber-50 text-amber-900" },
  done: { dot: "bg-emerald-500", bar: "bg-emerald-400", pill: "bg-emerald-100 text-emerald-800", chip: "bg-emerald-50 text-emerald-900" },
  canceled: { dot: "bg-slate-300", bar: "bg-slate-300", pill: "bg-slate-100 text-slate-500", chip: "bg-slate-50 text-slate-500" },
};

/** Group headings when grouped by status: a stronger tint of each status's colour, so they stand out from the rows. */
const STAGE_GROUP_TAG: Record<ProjectStage, string> = {
  backlog: "bg-orange-100 text-orange-900",
  next: "bg-slate-200 text-slate-800",
  now: "bg-amber-100 text-amber-900",
  done: "bg-emerald-100 text-emerald-800",
  canceled: "bg-slate-200 text-slate-600",
};

/** Priority group headings (11 Dec): Urgent red, High orange, Medium yellow, Low blue, none grey. The bars stay grey. */
const PRIORITY_GROUP_TAG: Record<ProjectPriority | "none", string> = {
  urgent: "bg-red-100 text-red-800",
  high: "bg-orange-100 text-orange-900",
  medium: "bg-yellow-100 text-yellow-900",
  low: "bg-sky-100 text-sky-900",
  none: "bg-slate-200 text-slate-800",
};

const COLUMNS = [
  // Order (11 Dec): what it is and how it stands first (priority, status, when), then the scores, then its jobs.
  { key: "project", label: "Project", width: 300 },
  { key: "priority", label: "Priority", width: 72 },
  { key: "stage", label: "Status", width: 150 },
  { key: "dates", label: "When", width: 200 },
  // Impact and ease sit side by side, each just wide enough for its bars.
  { key: "impact", label: "Impact", width: 64 },
  { key: "ease", label: "Ease", width: 64 },
  // Open jobs as one number, then where they stand.
  { key: "count", label: "Jobs", width: 70 },
  { key: "jobs", label: "Where it stands", width: 260 },
] as const;
const TABLE_WIDTH = COLUMNS.reduce((sum, c) => sum + c.width, 0);

function parseDay(s: string | null): number | null {
  return s ? Date.parse(`${s}T00:00:00Z`) : null;
}

function short(t: number): string {
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function mondayOf(t: number): number {
  const d = new Date(t);
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return utc - ((new Date(utc).getUTCDay() + 6) % 7) * DAY;
}

export function counts(jobs: RoadmapJob[]) {
  const n = (statuses: string[]) => jobs.filter((j) => statuses.includes(j.status)).length;
  return {
    todo: n(["up_next", "todo"]),
    building: n(["in_progress"]),
    review: n(["review"]),
    ready: n(["done"]),
    live: n(["live"]),
    shipped: n(["done", "live"]),
  };
}

export function RoadmapProjectsView(props: Props) {
  return <ProjectsTable {...props} />;
}

function ProjectsTable({ show, departments, closed, group, canSeePersonal, jobs, onPatchJob, onReorderJobs, onAddJob, authHeaders, onOpenProject, stickyTop }: Props) {
  const [saved, setSaved] = useState<RoadmapProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Each project's latest update, for the health chip on board cards. */
  const [latest, setLatest] = useState<Map<string, RoadmapProjectUpdate>>(() => new Map());
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [now] = useState(() => Date.now());
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await authHeaders();
      if (!headers || cancelled) return;
      const [res, updRes] = await Promise.all([
        fetch("/api/admin/roadmap/projects", { headers }).catch(() => null),
        fetch("/api/admin/roadmap/projects/updates", { headers }).catch(() => null),
      ]);
      const body = (await res?.json().catch(() => null)) as { projects?: RoadmapProject[]; error?: string } | null;
      const updBody = (await updRes?.json().catch(() => null)) as { updates?: RoadmapProjectUpdate[] } | null;
      if (cancelled) return;
      if (!res?.ok || !body?.projects) setError(body?.error ?? "Could not load projects.");
      else setSaved(body.projects);
      setLatest(new Map((updBody?.updates ?? []).map((u) => [u.project, u])));
    })();
    return () => {
      cancelled = true;
    };
  }, [authHeaders]);

  const rows: Row[] = useMemo(() => {
    if (!saved) return [];
    const byName = new Map(saved.map((p) => [p.name, p]));
    const names = new Set([...saved.map((p) => p.name), ...jobs.map((j) => j.project).filter((p): p is string => Boolean(p))]);
    return [...names]
      .filter((name) => !departments.length || departments.includes(projectSpace(name, byName.get(name)?.department)))
      .map((name) => {
        const p = byName.get(name);
        return p
          ? { ...p, saved: true }
          : { name, stage: "next" as const, goal: null, impact: null, ease: null, start_on: null, target_on: null, sort_order: 999, updated_at: "", initiative_id: null, brief: null, saved: false };
      });
  }, [saved, jobs, departments]);

  const jobsBy = useMemo(() => {
    const map = new Map<string, RoadmapJob[]>();
    for (const j of jobs) if (j.project) map.set(j.project, [...(map.get(j.project) ?? []), j]);
    return map;
  }, [jobs]);

  const save = async (name: string, patch: Partial<RoadmapProject>) => {
    setSaved((prev) => {
      const list = prev ?? [];
      return list.some((p) => p.name === name)
        ? list.map((p) =>
            p.name === name
              ? {
                  ...p,
                  ...patch,
                  // Same rule as the server: Done stamps the day it closed, Now or Next clears it.
                  ...(patch.stage
                    ? { done_at: isClosedStage(patch.stage) ? (isClosedStage(p.stage) ? p.done_at : new Date().toISOString()) : null }
                    : {}),
                }
              : p,
          )
        : [...list, { name, stage: "next", goal: null, impact: null, ease: null, start_on: null, target_on: null, sort_order: 999, updated_at: "", initiative_id: null, brief: null, ...patch }];
    });
    const headers = await authHeaders();
    if (!headers) return;
    const res = await fetch("/api/admin/roadmap/projects", { method: "PATCH", headers, body: JSON.stringify({ name, ...patch }) }).catch(() => null);
    if (!res?.ok) setError("That change didn't save. Refresh and try again.");
  };

  if (error && !saved) return <p className="mt-4 text-sm font-medium text-rose-600">{error}</p>;
  if (!saved) {
    return (
      <p className="flex items-center gap-2 py-10 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading projects…
      </p>
    );
  }

  // Closed projects (Completed, Canceled) show only if they closed inside the window under "Show closed projects".
  const days = CLOSED_OPTIONS.find((o) => o.key === closed)?.days ?? null;
  const visible = rows.filter(
    (r) => !isClosedStage(r.stage) || days === null || (days > 0 && Boolean(r.done_at) && now - Date.parse(r.done_at!) <= days * DAY),
  );
  const byOrder = (a: Row, b: Row) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  const inStage = (stage: ProjectStage) => visible.filter((r) => r.stage === stage).sort(byOrder);
  /** In Progress, Planned, Backlog, then closed: for groups that mix statuses. */
  const byStage = (list: Row[]) =>
    [...list].sort((a, b) => PROJECT_LIST_ORDER.indexOf(a.stage) - PROJECT_LIST_ORDER.indexOf(b.stage) || byOrder(a, b));
  type Group = { key: string; rows: Row[]; heading: ((open: boolean, toggle: () => void) => React.ReactNode) | null };
  /** Like ClickUp's group headings (11 Dec): a small grey arrow, a coloured tag, then how many. Rows' icons line up with the tag. */
  const groupHeading = (label: React.ReactNode, tag: string, count: number, open: boolean, toggle: () => void, hint?: string) => (
    <button type="button" aria-expanded={open} onClick={toggle} title={hint} className="inline-flex items-center py-1 text-left">
      <span className="flex w-5 shrink-0 justify-center">
        <Caret open={open} className="h-2.5 w-2.5 text-slate-400" />
      </span>
      <span className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold ${tag}`}>{label}</span>
      <span className="ml-3 text-sm tabular-nums text-slate-400">{count}</span>
      {hint ? <span className="ml-3 hidden text-xs text-slate-400 sm:inline">{hint}</span> : null}
    </button>
  );
  const departmentGroups: Group[] = visibleSpaces(canSeePersonal)
    .filter((d) => !departments.length || departments.includes(d))
    .map((d) => {
      const list = byStage(visible.filter((r) => projectSpace(r.name, r.department) === d));
      const label = d === PERSONAL_DEPARTMENT ? (
        <>
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {d}
        </>
      ) : (
        d
      );
      const hint = d === PERSONAL_DEPARTMENT ? "Only you can see these." : undefined;
      return { key: `department:${d}`, rows: list, heading: (open, toggle) => groupHeading(label, SPACE_TAG[d], list.length, open, toggle, hint) };
    });
  const statusGroups: Group[] = PROJECT_LIST_ORDER.map((stage) => ({
    key: stage,
    rows: inStage(stage),
    heading: (open, toggle) =>
      groupHeading(
        <>
          <StageIcon stage={stage} />
          {PROJECT_STAGE_META[stage].label}
        </>,
        STAGE_GROUP_TAG[stage],
        inStage(stage).length,
        open,
        toggle,
      ),
  }));
  const priorityGroups: Group[] = PRIORITY_GROUPS.map((p) => {
    const list = byStage(visible.filter((r) => (r.priority ?? null) === p));
    return {
      key: `priority:${p ?? "none"}`,
      rows: list,
      heading: (open, toggle) =>
        groupHeading(
          <>
            <PriorityIcon priority={p} />
            {p ? PROJECT_PRIORITY_LABEL[p] : "No priority"}
          </>,
          PRIORITY_GROUP_TAG[p ?? "none"],
          list.length,
          open,
          toggle,
        ),
    };
  });
  const groups: Group[] = group === "status" ? statusGroups : group === "priority" ? priorityGroups : departmentGroups;

  return (
    <div className="mt-4 pb-6">
      {error ? <p className="mb-3 text-sm font-medium text-rose-600">{error}</p> : null}

      {show === "timeline" ? <Timeline rows={[...inStage("now"), ...inStage("next")]} onOpen={onOpenProject} /> : null}
      {show === "board" ? (
        <ProjectBoard
          columns={PROJECT_STAGES.map((stage) => ({ stage, rows: inStage(stage) }))}
          jobsBy={jobsBy}
          latest={latest}
          onOpen={onOpenProject}
          onMove={(name, stage) => void save(name, { stage })}
        />
      ) : null}
      {show === "graph" ? <ProjectGrid rows={rows.filter((r) => !isClosedStage(r.stage))} onOpen={onOpenProject} /> : null}
      {show === "list" ? (
        <>

          {/* Sideways scroll only below lg: an overflow box would stop the headings sticking. */}
          <div className="mt-2 overflow-x-auto lg:overflow-visible">
            <table className="table-fixed text-left text-sm" style={{ width: TABLE_WIDTH }}>
              <colgroup>
                {COLUMNS.map((c) => (
                  <col key={c.key} style={{ width: c.width }} />
                ))}
              </colgroup>
              <thead className="text-xs font-medium text-slate-500">
                <tr>
                  {COLUMNS.map((c, i) => (
                    <th
                      key={c.key}
                      style={{ top: stickyTop }}
                      className={`sticky z-10 bg-[var(--app-canvas-base)] py-2.5 shadow-[inset_0_-1px_0_rgb(226_232_240)] ${i === 0 ? "pl-6 pr-4" : "px-3"}`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group, gi) => {
                const open = !group.heading || !collapsed.has(group.key);
                const toggle = () =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(group.key)) next.delete(group.key);
                    else next.add(group.key);
                    return next;
                  });
                return (
                  <tbody key={group.key}>
                    {group.heading ? (
                      <tr>
                        <td colSpan={COLUMNS.length} className={`pb-2 pl-1 ${gi === 0 ? "pt-3" : "pt-9"}`}>
                          {group.heading(open, toggle)}
                        </td>
                      </tr>
                    ) : null}
                    {open
                      ? group.rows.map((row) => (
                          <ProjectRows
                            key={row.name}
                            row={row}
                            jobs={jobsBy.get(row.name) ?? []}
                            expanded={openRows.has(row.name)}
                            onToggle={() =>
                              setOpenRows((cur) => {
                                const next = new Set(cur);
                                if (next.has(row.name)) next.delete(row.name);
                                else next.add(row.name);
                                return next;
                              })
                            }
                            onSave={save}
                            onPatchJob={onPatchJob}
                            onReorderJobs={onReorderJobs}
                            onAddJob={(title, area, sortOrder) => onAddJob(row.name, title, area, sortOrder)}
                            onOpenJobs={() => onOpenProject(row.name)}
                          />
                        ))
                      : null}
                    {open && !group.rows.length ? (
                      <tr className="border-t border-slate-200">
                        <td colSpan={COLUMNS.length} className="py-3 pl-6 text-sm text-slate-400">
                          Nothing here.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                );
              })}
            </table>
          </div>

        </>
      ) : null}
    </div>
  );
}

/** Open jobs first by how far along they are, then ideas and parked. */
export const JOB_ORDER = ["in_progress", "review", "done", "up_next", "todo", "evaluate", "parked"];

function ProjectRows({
  row,
  jobs,
  expanded,
  onToggle,
  onSave,
  onPatchJob,
  onReorderJobs,
  onAddJob,
  onOpenJobs,
}: {
  row: Row;
  jobs: RoadmapJob[];
  expanded: boolean;
  onToggle: () => void;
  onSave: (name: string, patch: Partial<RoadmapProject>) => void;
  onPatchJob: Props["onPatchJob"];
  onReorderJobs: (ordered: RoadmapJob[]) => void;
  onAddJob: (title: string, area: string, sortOrder: number) => Promise<RoadmapJob | null>;
  onOpenJobs: () => void;
}) {
  const router = useRouter();
  /** The job being dragged, and where it would land: before or after another job. */
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const c = counts(jobs);
  // Every job not yet live, ideas and parked ones included, so it matches the project's own page.
  // In the order they were dragged to (16 Dec); jobs never dragged fall back to how far along they are.
  const openJobs = jobs
    .filter((j) => j.status !== "live" && j.status !== "vetoed")
    .sort((a, b) => a.sort_order - b.sort_order || JOB_ORDER.indexOf(a.status) - JOB_ORDER.indexOf(b.status) || a.job_number - b.job_number);
  const ideas = jobs.filter((j) => j.status === "evaluate").length;
  const parked = jobs.filter((j) => j.status === "parked").length;
  // A new job is added in the project's usual category.
  const usualArea = (() => {
    const tally = new Map<string, number>();
    for (const j of jobs) tally.set(j.area, (tally.get(j.area) ?? 0) + 1);
    return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "platform";
  })();
  const areas = [...new Set<string>([...ROADMAP_AREAS, ...jobs.map((j) => j.area)])];

  const drop = () => {
    if (dragId && over && dragId !== over.id) {
      const moving = openJobs.find((j) => j.id === dragId);
      const rest = openJobs.filter((j) => j.id !== dragId);
      const at = rest.findIndex((j) => j.id === over.id) + (over.after ? 1 : 0);
      if (moving) onReorderJobs([...rest.slice(0, at), moving, ...rest.slice(at)]);
    }
    setDragId(null);
    setOver(null);
  };
  return (
    <>
      <tr className="group/row border-t border-slate-200 align-middle transition hover:bg-white/70">
        <td className="py-2.5 pl-1 pr-4">
          {/* Like ClickUp: the project icon lines up with the group tag; the arrow to show its jobs appears on hover. */}
          <div className="flex min-w-0 items-center">
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={expanded ? `Hide ${row.name}'s jobs` : `Show ${row.name}'s jobs`}
              onClick={onToggle}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded transition hover:bg-slate-200/70 focus-visible:opacity-100 ${
                expanded ? "" : "opacity-0 group-hover/row:opacity-100"
              }`}
            >
              <Caret open={expanded} className="h-2.5 w-2.5 text-slate-400" />
            </button>
            <ProjectIcon className="mr-2 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <button
              type="button"
              onClick={onOpenJobs}
              title={row.goal ? `${row.goal}\n\nOpen this project` : "Open this project"}
              className="truncate text-ui font-medium text-slate-900 transition hover:text-[#0c5290]"
            >
              {row.name}
            </button>
            {row.brief?.trim() ? (
              <span title="Has a description" className="ml-2 shrink-0 text-slate-400">
                <AlignLeft className="h-3 w-3" aria-label="Has a description" />
              </span>
            ) : null}
            {!row.saved ? <span className="ml-1.5 shrink-0 text-caption text-slate-400">new</span> : null}
          </div>
        </td>
        <td className="px-2 py-2">
          <PriorityDropdown look="icon" value={row.priority ?? null} onChange={(priority) => onSave(row.name, { priority })} />
        </td>
        <td className="px-2 py-2">
          <MetaDropdown
            bare
            display={
              <span className={`inline-flex items-center gap-1 rounded-md py-0.5 pl-2 pr-1.5 ${STAGE_GROUP_TAG[row.stage]}`} title="Change status">
                <StagePill stage={row.stage} tone="inherit" />
                <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden />
              </span>
            }
            options={PROJECT_STAGES.map((st) => ({
              key: st,
              selected: row.stage === st,
              onSelect: () => onSave(row.name, { stage: st }),
              node: <StagePill stage={st} />,
            }))}
          />
        </td>
        <td className="px-2 py-2">
          <DatesPicker row={row} onSave={onSave} />
        </td>
        <td className="px-2 py-2">
          <ScoreDropdown label="Impact" value={row.impact} names={ROADMAP_IMPACT_LEVELS} onChange={(v) => onSave(row.name, { impact: v })} />
        </td>
        <td className="px-2 py-2">
          <ScoreDropdown label="Ease" value={row.ease} names={PROJECT_EASE_LEVELS} onChange={(v) => onSave(row.name, { ease: v })} />
        </td>
        <td className="px-3 py-2.5">
          <span
            title={`${c.todo + c.building + c.review + c.ready} to do or under way, ${ideas} ideas, ${parked} parked, ${c.live} live`}
            className="text-sm tabular-nums text-slate-700"
          >
            {openJobs.length}
          </span>
        </td>
        <td className="px-3 py-2.5">
          <JobCounts c={c} />
        </td>
      </tr>
      {expanded
        ? openJobs.map((j) => {
            const line = over?.id === j.id && dragId !== j.id ? (over.after ? "shadow-[inset_0_-2px_0_rgb(14_165_233)]" : "shadow-[inset_0_2px_0_rgb(14_165_233)]") : "";
            return (
              // Like a row in the Jobs list grouped by project. Drag anywhere on it to change the order; click to open the job.
              <tr
                key={j.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", j.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDragId(j.id);
                }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const box = e.currentTarget.getBoundingClientRect();
                  const after = e.clientY > box.top + box.height / 2;
                  if (over?.id !== j.id || over.after !== after) setOver({ id: j.id, after });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  drop();
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOver(null);
                }}
                onClick={() => router.push(`/admin/roadmap/jobs/${j.job_number}`)}
                className={`group/job cursor-pointer border-t border-slate-200 align-middle transition hover:bg-white/70 ${dragId === j.id ? "opacity-40" : ""} ${line}`}
              >
                <td colSpan={4} className="relative py-2.5 pl-6 pr-4">
                  <GripVertical
                    aria-hidden
                    className="absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 cursor-grab text-slate-300 opacity-0 transition group-hover/job:opacity-100"
                  />
                  <div className="flex min-w-0 items-center gap-2">
                    <JobStatusMenu status={j.status} onChange={(status) => onPatchJob(j.id, { status })} />
                    <span className="w-8 shrink-0 text-right text-xs font-medium text-slate-400">
                      <JobNumber n={j.job_number} />
                    </span>
                    {j.urgent ? <UrgentFlag /> : null}
                    {j.quick_win ? <QuickWinIcon /> : null}
                    <span className="truncate font-medium text-slate-900">{j.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <JobMetaBadges job={j} />
                    </span>
                  </div>
                </td>
                <td className="px-1.5 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <ScoreDropdown compact={{ label: "Impact" }} value={j.impact} names={ROADMAP_IMPACT_LEVELS} onChange={(impact) => onPatchJob(j.id, { impact })} />
                </td>
                <td className="px-1.5 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <ScoreDropdown compact={{ label: "Ease" }} value={j.ease} names={ROADMAP_EASE_LEVELS} onChange={(ease) => onPatchJob(j.id, { ease })} />
                </td>
                <td className="px-3 py-2.5">
                  <TotalBadge total={j.impact && j.ease ? j.impact + j.ease : null} />
                </td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${areaMeta(j.area).dot}`} />
                    <span className="truncate">{areaMeta(j.area).label}</span>
                  </span>
                </td>
              </tr>
            );
          })
        : null}
      {expanded ? (
        <tr>
          <td colSpan={COLUMNS.length} className="pb-1 pl-5 pt-0.5">
            <div className="max-w-sm">
              {adding ? (
                <AddJobComposer
                  areas={areas}
                  defaultArea={usualArea}
                  onSubmit={async (title, area) => {
                    // At the bottom of the project's jobs.
                    await onAddJob(title, area, Math.max(0, ...openJobs.map((j) => j.sort_order)) + 1);
                  }}
                  onCancel={() => setAdding(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-slate-400/80 transition hover:bg-slate-200/60 hover:text-slate-600"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              )}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Where a project's jobs stand: a status icon and a count each, in workflow order. Live jobs are left out (11 Dec). */
export function JobCounts({ c }: { c: ReturnType<typeof counts> }) {
  const parts = (
    [
      { n: c.todo, status: "todo", label: "to do" },
      { n: c.building, status: "in_progress", label: "in progress" },
      { n: c.review, status: "review", label: "to review" },
      { n: c.ready, status: "done", label: "ready" },
    ] as const
  ).filter((p) => p.n > 0);
  if (!parts.length) return <span className="text-xs text-slate-400">{c.live ? "Nothing open" : "No jobs yet"}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {parts.map((p) => (
        <span key={p.status} title={`${p.n} ${p.label}`} className="inline-flex items-center gap-1 text-sm tabular-nums text-slate-700">
          <StatusIcon status={p.status} />
          {p.n}
        </span>
      ))}
    </span>
  );
}

/** A status as Linear shows it: its circle, then its name. */
export function StagePill({ stage, tone = "plain" }: { stage: ProjectStage; tone?: "plain" | "inherit" }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium ${tone === "plain" ? "text-slate-800" : ""}`}>
      <StageIcon stage={stage} />
      {PROJECT_STAGE_META[stage].label}
    </span>
  );
}

/** Linear's status circles: Backlog dashed, Planned empty, In Progress half full, Completed green tick, Canceled grey cross. */
export function StageIcon({ stage, className = "h-3.5 w-3.5" }: { stage: ProjectStage; className?: string }) {
  return (
    <svg viewBox="0 0 14 14" className={`shrink-0 ${className}`} aria-hidden>
      {stage === "backlog" ? <circle cx="7" cy="7" r="5.75" fill="none" stroke="#f97316" strokeWidth="1.5" strokeDasharray="2.2 2" /> : null}
      {stage === "next" ? <circle cx="7" cy="7" r="5.75" fill="none" stroke="#94a3b8" strokeWidth="1.5" /> : null}
      {stage === "now" ? (
        <>
          <circle cx="7" cy="7" r="5.75" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
          <path d="M7 3.5 A3.5 3.5 0 0 1 7 10.5 Z" fill="#f59e0b" />
        </>
      ) : null}
      {stage === "done" ? (
        <>
          <circle cx="7" cy="7" r="6.5" fill="#10b981" />
          <path d="M4.3 7.2 6.2 9 9.8 5.2" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {stage === "canceled" ? (
        <>
          <circle cx="7" cy="7" r="6.5" fill="#94a3b8" />
          <path d="M5 5l4 4M9 5l-4 4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : null}
    </svg>
  );
}

/** "19 Oct → 6 Nov · 3 wks", or Add dates; opens two date boxes. */
export function DatesPicker({ row, onSave }: { row: RoadmapProject; onSave: (name: string, patch: Partial<RoadmapProject>) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const from = parseDay(row.start_on);
  const to = parseDay(row.target_on);
  const weeks = from && to ? Math.max(1, Math.round((to - from) / (7 * DAY))) : null;
  const box = fieldClass("input", "small");
  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm transition ${
          from || to ? "text-slate-800 hover:bg-slate-200/60" : "border border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
        }`}
      >
        {from || to ? (
          <>
            <span className="font-medium tabular-nums">
              {from ? short(from) : "?"} → {to ? short(to) : "?"}
            </span>
            {weeks ? <span className="text-xs tabular-nums text-slate-400">{weeks} wk{weeks === 1 ? "" : "s"}</span> : null}
          </>
        ) : (
          <>
            <CalendarRange className="h-3.5 w-3.5" aria-hidden />
            Add dates
          </>
        )}
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <p className="text-xs text-slate-500">Rough is fine. Move them as things change.</p>
          <label className="mt-2 block text-xs font-medium text-slate-600">
            Start
            <input id={`from-${row.name}`} type="date" className={`${box} mt-1`} value={row.start_on ?? ""} onChange={(e) => onSave(row.name, { start_on: e.target.value || null })} />
          </label>
          <label className="mt-2 block text-xs font-medium text-slate-600">
            Aim to finish
            <input id={`to-${row.name}`} type="date" className={`${box} mt-1`} value={row.target_on ?? ""} onChange={(e) => onSave(row.name, { target_on: e.target.value || null })} />
          </label>
          {from || to ? (
            <button
              type="button"
              onClick={() => {
                onSave(row.name, { start_on: null, target_on: null });
                setOpen(false);
              }}
              className="mt-2 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Clear dates
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The next 12 weeks: a bar per dated project, months across the top, a line for today. */
function Timeline({ rows, onOpen }: { rows: Row[]; onOpen: (name: string) => void }) {
  const [now] = useState(() => Date.now());
  const start = mondayOf(now);
  const end = start + WEEKS * 7 * DAY;
  const at = (t: number) => Math.min(100, Math.max(0, ((t - start) / (end - start)) * 100));
  const dated = rows
    .filter((r) => r.start_on || r.target_on)
    .sort((a, b) => (parseDay(a.start_on) ?? parseDay(a.target_on)!) - (parseDay(b.start_on) ?? parseDay(b.target_on)!));
  const undated = rows.filter((r) => !r.start_on && !r.target_on);
  const weeks = Array.from({ length: WEEKS }, (_, i) => start + i * 7 * DAY);

  return (
    <section className={cardClass("plain", "px-4 pb-4 pt-3.5")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-medium tracking-[-0.01em] text-slate-950">The next 12 weeks</h2>
        <p className="text-xs text-slate-400">Rough dates. Set them in the When column.</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="relative min-w-[46rem]">
          <div className="grid grid-cols-[11rem_minmax(0,1fr)]">
            <span />
            <div className="relative grid pt-6" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
              {weeks.map((w) => (
                <span key={w} className="border-l border-slate-100 pb-1.5 pl-1.5 text-caption tabular-nums text-slate-400">
                  {short(w)}
                </span>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            {dated.map((r) => {
              const from = parseDay(r.start_on) ?? parseDay(r.target_on)!;
              const to = (parseDay(r.target_on) ?? from) + DAY;
              const left = at(from);
              const width = Math.max(at(to) - left, 1.5);
              return (
                <div key={r.name} className="grid grid-cols-[11rem_minmax(0,1fr)] items-center">
                  <button type="button" onClick={() => onOpen(r.name)} className="truncate pr-3 text-left text-sm text-slate-700 hover:text-[#0c5290]" title={r.goal ?? r.name}>
                    {r.name}
                  </button>
                  <div className="relative h-7">
                    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }} aria-hidden>
                      {weeks.map((w) => (
                        <span key={w} className="border-l border-slate-100" />
                      ))}
                    </div>
                    {to < start || from > end ? (
                      <span className="absolute inset-y-0 left-2 flex items-center text-xs text-slate-400">Outside these 12 weeks</span>
                    ) : (
                      <span
                        className={`absolute inset-y-1 z-10 flex items-center overflow-hidden rounded-full px-2.5 text-xs font-medium text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)] ${STAGE_TONE[r.stage].bar}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                        title={`${r.name}: ${short(from)} to ${short(to - DAY)}`}
                      >
                        <span className="truncate">
                          {short(from)} → {short(to - DAY)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Today, across every row. */}
          <div className="pointer-events-none absolute bottom-0 top-0 grid w-full grid-cols-[11rem_minmax(0,1fr)]" aria-hidden>
            <span />
            <div className="relative">
              <span className="absolute bottom-0 top-4 w-px bg-rose-400" style={{ left: `${at(now)}%` }} />
              <span className="absolute top-0 -translate-x-1/2 rounded-full bg-rose-500 px-1.5 text-caption font-semibold leading-4 text-white" style={{ left: `${at(now)}%` }}>
                Today
              </span>
            </div>
          </div>
        </div>
      </div>
      {undated.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="text-xs text-slate-400">No dates yet</span>
          {undated.map((r) => (
            <span key={r.name} className={`rounded-full px-2 py-0.5 text-xs font-medium ${STAGE_TONE[r.stage].chip}`}>
              {r.name}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Projects as a board, like Linear's: a column per stage; drag a card to move it, click to open it. */
function ProjectBoard({
  columns,
  jobsBy,
  latest,
  onOpen,
  onMove,
}: {
  columns: { stage: ProjectStage; rows: Row[] }[];
  jobsBy: Map<string, RoadmapJob[]>;
  latest: Map<string, RoadmapProjectUpdate>;
  onOpen: (name: string) => void;
  onMove: (name: string, stage: ProjectStage) => void;
}) {
  const [over, setOver] = useState<ProjectStage | null>(null);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {columns.map(({ stage, rows }) => (
        <section
          key={stage}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(stage);
          }}
          onDragLeave={() => setOver((cur) => (cur === stage ? null : cur))}
          onDrop={(e) => {
            e.preventDefault();
            setOver(null);
            const name = e.dataTransfer.getData("text/plain");
            if (name) onMove(name, stage);
          }}
          className={`flex min-h-40 flex-col rounded-xl p-2 transition ${over === stage ? "bg-sky-50 ring-2 ring-sky-200" : "bg-slate-100/70"}`}
        >
          <h2 className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-sm font-medium text-slate-900" title={PROJECT_STAGE_META[stage].hint}>
            <StageIcon stage={stage} />
            {PROJECT_STAGE_META[stage].label}
            <span className="tabular-nums text-slate-400">{rows.length}</span>
          </h2>
          <div className="flex flex-col gap-2">
            {rows.map((row) => {
              const c = counts(jobsBy.get(row.name) ?? []);
              const open = c.review + c.building + c.todo;
              return (
                <button
                  key={row.name}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", row.name);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => onOpen(row.name)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-slate-300 hover:shadow-sm active:cursor-grabbing"
                >
                  <span className="flex items-start gap-2">
                    <ProjectIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                    <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-slate-900">{row.name}</span>
                  </span>
                  {row.goal ? <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-slate-500">{row.goal}</span> : null}
                  <span className="mt-2.5 flex flex-wrap items-center gap-2">
                    <ScoreBarsPair impact={row.impact} ease={row.ease} impactNames={ROADMAP_IMPACT_LEVELS} easeNames={PROJECT_EASE_LEVELS} />
                    {stage === "now" || stage === "next" ? <HealthChip health={healthOf(latest.get(row.name))} /> : null}
                    <span className="ml-auto text-xs tabular-nums text-slate-400" title={`${open} open, ${c.shipped} shipped`}>
                      {open} open · {c.shipped} live
                    </span>
                  </span>
                </button>
              );
            })}
            {!rows.length ? <p className="px-1.5 py-3 text-xs text-slate-400">Drop a project here.</p> : null}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Where each project sits: top right is worth most for the least effort. */
function ProjectGrid({ rows, onOpen }: { rows: Row[]; onOpen: (name: string) => void }) {
  const scored = rows.filter((r) => r.impact && r.ease);
  const unscored = rows.filter((r) => !(r.impact && r.ease));
  const scores = [1, 2, 3, 4, 5];
  return (
    <section className={cardClass("plain", "px-4 pb-4 pt-3.5")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-medium tracking-[-0.01em] text-slate-950">Where each project sits</h2>
        <p className="text-xs text-slate-400">Top right: worth most for the least effort. Parked left out.</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[40rem] grid-cols-[1.5rem_repeat(5,minmax(0,1fr))] gap-1">
          {[5, 4, 3, 2, 1].map((impact) => (
            <div key={impact} className="contents">
              <span className="flex items-center justify-center text-xs font-semibold tabular-nums text-slate-500" title={`Impact ${impact}: ${ROADMAP_IMPACT_LEVELS[impact]}`}>
                {impact}
              </span>
              {scores.map((ease) => (
                <div key={ease} className={`flex min-h-14 flex-wrap content-start gap-1 rounded-lg p-1.5 ${impact >= 4 && ease >= 3 ? "bg-emerald-50/80" : "bg-slate-50"}`}>
                  {scored
                    .filter((r) => r.impact === impact && r.ease === ease)
                    .map((r) => (
                      <button key={r.name} type="button" onClick={() => onOpen(r.name)} title={r.goal ?? undefined} className={`rounded-full px-2 py-0.5 text-xs font-medium transition hover:opacity-80 ${STAGE_TONE[r.stage].chip}`}>
                        {r.name}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          ))}
          <span />
          {scores.map((ease) => (
            <span key={ease} className="pt-1 text-center text-caption text-slate-400">
              {PROJECT_EASE_LEVELS[ease]}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        {(["now", "next"] as const).map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5">
            <StageIcon stage={st} />
            {PROJECT_STAGE_META[st].label}
          </span>
        ))}
        {unscored.length ? <span className="text-slate-400">· Not scored: {unscored.map((r) => r.name).join(", ")}</span> : null}
      </div>
    </section>
  );
}
