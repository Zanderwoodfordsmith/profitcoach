"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Lock, Shapes } from "lucide-react";
import { LessonImportTabs } from "@/components/admin/LessonImportTabs";
import { StickyPageHeader } from "@/components/layout/StickyPageHeader";
import {
  PERSONAL_DEPARTMENT,
  PROJECT_LIST_ORDER,
  isClosedStage,
  type Department,
  type RoadmapArea,
  type RoadmapProject,
} from "@/lib/roadmap/projectTypes";
import type { RoadmapJob } from "@/lib/roadmap/types";
import { DepartmentTag } from "./DepartmentDropdown";
import { PriorityIcon } from "./ProjectPriority";
import { StageIcon } from "./RoadmapProjectsView";
import { RoadmapWriteUp } from "./RoadmapWriteUp";
import { AreaScoreSection } from "./areaScore/AreaScoreSection";
import { JobPageBar, PAGE_HEADING, SidePanel } from "./roadmapPage";
import { SPACE_TAG, projectSpace } from "./spaces";
import { areaHref, projectHref, roadmapAuthHeaders, useRoadmapData } from "./useRoadmapData";

/**
 * Areas (11 Dec): Acquisition, Product, Client Success and Personal (Zander's
 * alone). Each has a page like a project's: its write-up on the left (direction,
 * milestones, notes), its projects on the right. The top layer above projects.
 */
function useAreas() {
  const data = useRoadmapData();
  const [areas, setAreas] = useState<RoadmapArea[] | null>(null);
  const [areaError, setAreaError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await roadmapAuthHeaders();
      if (!headers) return;
      const res = await fetch("/api/admin/roadmap/areas", { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { areas?: RoadmapArea[]; error?: string } | null;
      if (cancelled) return;
      if (!res?.ok || !body?.areas) setAreaError(body?.error ?? "Could not load areas.");
      else setAreas(body.areas);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const saveBrief = useCallback(async (name: Department, brief: string | null) => {
    setAreas((prev) => prev?.map((a) => (a.name === name ? { ...a, brief } : a)) ?? prev);
    const headers = await roadmapAuthHeaders();
    const res = headers
      ? await fetch("/api/admin/roadmap/areas", { method: "PATCH", headers, body: JSON.stringify({ name, brief }) }).catch(() => null)
      : null;
    if (!res?.ok) setAreaError("That didn't save. Refresh and try again.");
  }, []);
  /** Each area's projects, open ones first (In Progress, Planned, Backlog), then closed. */
  const projectsIn = useCallback(
    (area: Department): RoadmapProject[] =>
      (data.projects ?? [])
        .filter((p) => projectSpace(p.name, p.department) === area)
        .sort((a, b) => PROJECT_LIST_ORDER.indexOf(a.stage) - PROJECT_LIST_ORDER.indexOf(b.stage) || a.sort_order - b.sort_order),
    [data.projects],
  );
  return { ...data, areas, areaError, saveBrief, projectsIn };
}

function openJobsIn(jobs: RoadmapJob[] | null, projects: RoadmapProject[]): number {
  const names = new Set(projects.filter((p) => !isClosedStage(p.stage)).map((p) => p.name));
  return (jobs ?? []).filter((j) => j.project && names.has(j.project) && j.status !== "live" && j.status !== "vetoed").length;
}

function useHeaderHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, height };
}

/** The area's coloured square, like a project's icon tile. */
function AreaTile({ area }: { area: Department }) {
  return (
    <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${SPACE_TAG[area]}`} aria-hidden>
      {area === PERSONAL_DEPARTMENT ? <Lock className="h-5 w-5" /> : <Shapes className="h-5 w-5" />}
    </span>
  );
}

/** Areas tab (11 Dec): a table like Projects. One row per area: its direction line, then how its work stands. */
const AREA_COLUMNS = [
  { key: "area", label: "Area", width: 220 },
  { key: "direction", label: "Direction", width: 380 },
  { key: "projects", label: "Projects", width: 90, right: true },
  { key: "now", label: "In progress", width: 100, right: true },
  { key: "jobs", label: "Open jobs", width: 100, right: true },
  { key: "urgent", label: "Urgent", width: 80, right: true },
] as const;

export function RoadmapAreasTab() {
  const state = useAreas();
  const header = useHeaderHeight();
  const width = AREA_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  return (
    <div className="w-full">
      <StickyPageHeader
        rootRef={header.ref}
        title="Projects & Jobs"
        description="Areas are the parts of the business. Each holds projects; open one for its direction and notes."
        tabs={<LessonImportTabs />}
      />
      {state.areaError ? <p className="mt-4 text-sm font-medium text-rose-600">{state.areaError}</p> : null}
      {!state.areas || !state.projects ? (
        <p className="py-10 text-sm text-slate-500">Loading areas…</p>
      ) : (
        <>
        <AreaScoreSection areas={state.areas} />
        <div className="mt-10 overflow-x-auto lg:overflow-visible">
          <table className="table-fixed text-left text-sm" style={{ width }}>
            <colgroup>
              {AREA_COLUMNS.map((c) => (
                <col key={c.key} style={{ width: c.width }} />
              ))}
            </colgroup>
            <thead className="text-xs font-medium text-slate-500">
              <tr>
                {AREA_COLUMNS.map((c, i) => (
                  <th
                    key={c.key}
                    style={{ top: header.height }}
                    className={`sticky z-10 bg-[var(--app-canvas-base)] py-2.5 shadow-[inset_0_-1px_0_rgb(226_232_240)] ${i === 0 ? "pl-1 pr-4" : "px-3"} ${"right" in c && c.right ? "text-right" : ""}`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.areas.map((a) => {
                const projects = state.projectsIn(a.name);
                const open = projects.filter((p) => !isClosedStage(p.stage));
                const now = open.filter((p) => p.stage === "now").length;
                const urgent = open.filter((p) => p.priority === "urgent").length;
                const firstLine = (a.brief ?? "").split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "");
                const href = areaHref(a.name);
                const cell = "block py-3";
                return (
                  <tr key={a.name} className="group border-t border-slate-200 align-middle transition hover:bg-white/70">
                    <td className="pl-1 pr-4">
                      <Link href={href} className={`${cell} inline-flex`}>
                        <DepartmentTag department={a.name} />
                      </Link>
                    </td>
                    <td className="px-3">
                      <Link href={href} className={`${cell} truncate text-slate-600`}>
                        {firstLine || <span className="text-slate-400">Add its direction</span>}
                      </Link>
                    </td>
                    <td className="px-3 text-right">
                      <Link href={href} className={`${cell} tabular-nums text-slate-700`}>{open.length}</Link>
                    </td>
                    <td className="px-3 text-right">
                      <Link href={href} className={`${cell} tabular-nums ${now ? "text-slate-700" : "text-slate-300"}`}>{now}</Link>
                    </td>
                    <td className="px-3 text-right">
                      <Link href={href} className={`${cell} tabular-nums text-slate-700`}>{openJobsIn(state.jobs, projects)}</Link>
                    </td>
                    <td className="px-3 text-right">
                      <Link href={href} className={`${cell} inline-flex w-full items-center justify-end gap-1.5`}>
                        {urgent ? (
                          <>
                            <PriorityIcon priority="urgent" />
                            <span className="tabular-nums text-slate-700">{urgent}</span>
                          </>
                        ) : (
                          <span className="text-slate-300">–</span>
                        )}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

/** One area's page, laid out like a project's: write-up left, its projects right. */
export function RoadmapAreaPage({ name }: { name: string }) {
  const state = useAreas();
  const header = useHeaderHeight();
  const area = useMemo(() => state.areas?.find((a) => a.name === name) ?? null, [state.areas, name]);
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [closedOpen, setClosedOpen] = useState(false);
  const loading = !state.areas || !state.projects;

  const projects = area ? state.projectsIn(area.name) : [];
  const open = projects.filter((p) => !isClosedStage(p.stage));
  const closed = projects.filter((p) => isClosedStage(p.stage));
  const projectRow = (p: RoadmapProject) => (
    <li key={p.name}>
      <Link href={projectHref(p.name)} className="group flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-slate-50">
        <StageIcon stage={p.stage} />
        <span className="min-w-0 flex-1 truncate text-slate-700 group-hover:text-[#0c5290]">{p.name}</span>
        {p.priority ? <PriorityIcon priority={p.priority} /> : null}
      </Link>
    </li>
  );

  const trail = (
    <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
      <Link href="/admin/roadmap/areas" className="shrink-0 hover:text-slate-900">
        Areas
      </Link>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
      <span className="truncate font-medium text-slate-900">{name}</span>
    </nav>
  );

  const sidePanels = (
    <SidePanel title="Projects" meta={String(open.length)} open={projectsOpen} onToggle={() => setProjectsOpen((o) => !o)}>
      {open.length ? <ul className="-mx-1.5">{open.map(projectRow)}</ul> : <p className="text-sm text-slate-400">No open projects.</p>}
      {closed.length ? (
        <div className="mt-2">
          <button type="button" onClick={() => setClosedOpen((o) => !o)} className="text-caption font-medium text-slate-400 hover:text-slate-700">
            {closedOpen ? "Hide" : "Show"} {closed.length} closed
          </button>
          {closedOpen ? <ul className="-mx-1.5 mt-1">{closed.map(projectRow)}</ul> : null}
        </div>
      ) : null}
    </SidePanel>
  );

  return (
    <div className="w-full">
      <StickyPageHeader rootRef={header.ref} title="Projects & Jobs" tabs={<LessonImportTabs />} />
      <div className="-mx-4 bg-white px-4 md:-mx-8 md:-mb-6 md:px-8" style={{ minHeight: `calc(100dvh - ${header.height}px)` }}>
        {state.areaError ? <p className="pt-4 text-sm font-medium text-rose-600">{state.areaError}</p> : null}
        {loading ? <p className="py-10 text-sm text-slate-500">Loading the area…</p> : null}
        {!loading && !area ? (
          <p className="py-10 text-sm text-slate-500">
            There&apos;s no area with that name.{" "}
            <Link href="/admin/roadmap/areas" className="font-medium text-[#0c5290] hover:underline">
              See all areas
            </Link>
          </p>
        ) : null}
        {!loading && area ? (
          <>
            <JobPageBar trail={trail} stickyTop={header.height} />
            <div className="mt-8 grid gap-10 pb-16 lg:grid-cols-[minmax(0,46rem)_20rem] lg:gap-12">
              <main className="min-w-0">
                <AreaTile area={area.name} />
                <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 md:text-heading">{area.name}</h1>
                {area.name === PERSONAL_DEPARTMENT ? <p className="mt-1 text-sm text-slate-500">Only you can see this.</p> : null}
                <h3 className={PAGE_HEADING}>Direction and notes</h3>
                <div className="mt-2">
                  <RoadmapWriteUp
                    value={area.brief}
                    onSave={(brief) => void state.saveBrief(area.name, brief)}
                    placeholder="Where this area is heading, its milestones, notes…"
                  />
                </div>
                <div className="mt-8 border-t border-slate-200 pt-4 lg:hidden">{sidePanels}</div>
              </main>
              <aside className="min-w-0 self-start border-l border-slate-200 pl-8 max-lg:hidden">{sidePanels}</aside>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
