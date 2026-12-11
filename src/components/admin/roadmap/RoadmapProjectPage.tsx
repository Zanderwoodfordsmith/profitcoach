"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarRange, ChevronRight, CircleDot, Gauge, Shapes, SignalHigh, Zap } from "lucide-react";
import { LessonImportTabs } from "@/components/admin/LessonImportTabs";
import { StickyPageHeader } from "@/components/layout/StickyPageHeader";
import {
  PROJECT_EASE_LEVELS,
  PROJECT_STAGE_META,
  PROJECT_STAGES,
  type RoadmapProject,
} from "@/lib/roadmap/projectTypes";
import { ROADMAP_IMPACT_LEVELS } from "@/lib/roadmap/types";
import { ProjectUpdates } from "./ProjectUpdates";
import { RoadmapJobsBoard } from "./RoadmapJobsBoard";
import { ProjectNav } from "./RoadmapPageHeaders";
import { ProjectIcon } from "./roadmapIcons";
import { DatesPicker, JOB_ORDER, StageIcon, StagePill, counts } from "./RoadmapProjectsView";
import { DepartmentDropdown } from "./DepartmentDropdown";
import { PriorityDropdown } from "./ProjectPriority";
import { projectSpace } from "./spaces";
import { RoadmapWriteUp } from "./RoadmapWriteUp";
import { MetaDropdown, ScoreDropdown } from "./roadmapUi";
import { QuickAddJobs } from "./QuickAddJobs";
import { PropertyPill } from "./roadmapPills";
import { JobPageBar, MetaRow, PAGE_HEADING, SidePanel } from "./roadmapPage";
import { areaHref, blankProject, projectHref, useRoadmapData } from "./useRoadmapData";

function useProject(name: string) {
  const data = useRoadmapData();
  const { jobs, projects } = data;
  const project: RoadmapProject = useMemo(
    () => projects?.find((p) => p.name === name) ?? blankProject(name),
    [projects, name]
  );
  const mine = useMemo(() => (jobs ?? []).filter((j) => j.project === name), [jobs, name]);
  const loading = !jobs || !projects;
  const unknown = !loading && !projects.some((p) => p.name === name) && mine.length === 0;
  return { ...data, project, mine, loading, unknown };
}

/** The top menu, then one flat white page under it, as on a job's page. */
function ProjectShell({ state, children }: { state: ReturnType<typeof useProject>; children: (stickyTop: number) => React.ReactNode }) {
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeaderHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="w-full">
      <StickyPageHeader rootRef={headerRef} title="Projects & Jobs" tabs={<LessonImportTabs />} />
      <div className="-mx-4 bg-white px-4 md:-mx-8 md:-mb-6 md:px-8" style={{ minHeight: `calc(100dvh - ${headerHeight}px)` }}>
        {state.error ? <p className="pt-4 text-sm font-medium text-rose-600">{state.error}</p> : null}
        {state.loading ? <p className="py-10 text-sm text-slate-500">Loading the project…</p> : null}
        {state.unknown ? (
          <p className="py-10 text-sm text-slate-500">
            No project has that name.{" "}
            <Link href="/admin/roadmap/projects" className="font-medium text-[#0c5290] hover:underline">
              See all projects
            </Link>
          </p>
        ) : null}
        {!state.loading && !state.unknown ? children(headerHeight) : null}
      </div>
    </div>
  );
}

/**
 * One page per project, laid out like a job's page (11 Dec): the slim bar
 * with department › project, the writing on the left, then Properties and
 * Jobs in the side panel on the right.
 */
export function RoadmapProjectOverview({ name }: { name: string }) {
  const state = useProject(name);
  const { project, mine, saveProject, noteUpdate } = state;
  const save = (patch: Partial<RoadmapProject>) => void saveProject(name, patch);
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [jobsOpen, setJobsOpen] = useState(true);

  // The box follows the saved goal (it arrives after the first load).
  const [goal, setGoal] = useState(project.goal ?? "");
  const [savedGoal, setSavedGoal] = useState(project.goal);
  if (savedGoal !== project.goal) {
    setSavedGoal(project.goal);
    setGoal(project.goal ?? "");
  }

  const c = counts(mine);
  const openJobs = mine
    .filter((j) => j.status !== "live" && j.status !== "vetoed")
    .sort((a, b) => JOB_ORDER.indexOf(a.status) - JOB_ORDER.indexOf(b.status) || a.sort_order - b.sort_order);
  const department = projectSpace(project.name, project.department);

  const trail = (
    <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
      <Link href={areaHref(department)} className="shrink-0 font-medium text-slate-700 hover:text-slate-900 max-sm:hidden">
        {department}
      </Link>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 max-sm:hidden" aria-hidden />
      <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-slate-900">
        <ProjectIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">{name}</span>
      </span>
    </nav>
  );

  const statusMenu = (
    <MetaDropdown
      bare
      alignRight
      display={
        <PropertyPill>
          <StageIcon stage={project.stage} />
          {PROJECT_STAGE_META[project.stage].label}
        </PropertyPill>
      }
      options={PROJECT_STAGES.map((st) => ({
        key: st,
        selected: project.stage === st,
        onSelect: () => save({ stage: st }),
        node: <StagePill stage={st} />,
      }))}
    />
  );

  const properties = (
    <div className="flex flex-col gap-1">
      <MetaRow narrow icon={CircleDot} label="Status">
        <MetaDropdown
          display={<StagePill stage={project.stage} />}
          options={PROJECT_STAGES.map((st) => ({
            key: st,
            selected: project.stage === st,
            onSelect: () => save({ stage: st }),
            node: <StagePill stage={st} />,
          }))}
        />
      </MetaRow>
      <MetaRow narrow icon={SignalHigh} label="Priority">
        <PriorityDropdown value={project.priority ?? null} onChange={(priority) => save({ priority })} />
      </MetaRow>
      <MetaRow narrow icon={Shapes} label="Area">
        <DepartmentDropdown value={department} canSeePersonal={state.canSeePersonal} onChange={(d) => save({ department: d })} />
      </MetaRow>
      <MetaRow narrow icon={Zap} label="Impact">
        <ScoreDropdown label="Impact" value={project.impact} names={ROADMAP_IMPACT_LEVELS} onChange={(impact) => save({ impact })} />
      </MetaRow>
      <MetaRow narrow icon={Gauge} label="Ease">
        <ScoreDropdown label="Ease" value={project.ease} names={PROJECT_EASE_LEVELS} onChange={(ease) => save({ ease })} />
      </MetaRow>
      <MetaRow narrow icon={CalendarRange} label="Dates">
        <DatesPicker row={project} onSave={(_, patch) => save(patch)} />
      </MetaRow>
    </div>
  );

  const jobsList = (
    <div>
      <QuickAddJobs jobs={openJobs} onAdd={(title) => state.addJob(name, title)} empty="No open jobs." />
      <p className="mt-2 flex items-center justify-between text-caption text-slate-400">
        <span className="tabular-nums">{c.live ? `${c.live} live` : null}</span>
        <Link href={projectHref(name, "jobs")} className="font-medium text-[#0c5290] hover:underline">
          Open on the board
        </Link>
      </p>
    </div>
  );

  const sidePanels = (
    <>
      <SidePanel title="Properties" open={propertiesOpen} onToggle={() => setPropertiesOpen((o) => !o)}>
        {properties}
      </SidePanel>
      <SidePanel title="Jobs" meta={String(openJobs.length)} open={jobsOpen} onToggle={() => setJobsOpen((o) => !o)}>
        {jobsList}
      </SidePanel>
    </>
  );

  return (
    <ProjectShell state={state}>
      {(stickyTop) => (
        <>
          <JobPageBar trail={trail} actions={statusMenu} stickyTop={stickyTop} />
          {/* Like a job's page: the writing on the left, Properties and Jobs right beside it. */}
          <div className="mt-8 grid gap-10 pb-16 lg:grid-cols-[minmax(0,46rem)_20rem] lg:gap-12">
            <main className="min-w-0">
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${
                  project.stage === "done"
                    ? "bg-emerald-50 text-emerald-700"
                    : project.stage === "canceled"
                      ? "bg-slate-100 text-slate-500"
                      : "bg-[#0c5290]/[0.08] text-[#0c5290]"
                }`}
                aria-hidden
              >
                <ProjectIcon className="h-5 w-5" />
              </span>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 md:text-heading">{name}</h1>
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                onBlur={() => {
                  if (goal.trim() !== (project.goal ?? "")) save({ goal: goal.trim() || null });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
                placeholder="Add a short summary…"
                aria-label="Summary"
                className="mt-1 w-full border-0 bg-transparent p-0 text-[15px] text-slate-600 placeholder:text-slate-400 focus:outline-none focus:ring-0"
              />

              <h3 className={PAGE_HEADING}>Description</h3>
              <div className="mt-2">
                <RoadmapWriteUp
                  value={project.brief}
                  onSave={(brief) => save({ brief })}
                  placeholder="Write a description, a project brief, or collect ideas…"
                />
              </div>

              {/* Phones: Properties and Jobs come after the writing, before the updates. */}
              <div className="mt-8 border-t border-slate-200 pt-4 lg:hidden">{sidePanels}</div>

              {/* ProjectUpdates brings its own "Updates" heading. */}
              <section className="mt-10 border-t border-slate-200 pt-6">
                <ProjectUpdates project={name} onPosted={noteUpdate} />
              </section>
            </main>
            <aside className="min-w-0 self-start border-l border-slate-200 pl-8 max-lg:hidden">{sidePanels}</aside>
          </div>
        </>
      )}
    </ProjectShell>
  );
}

/** The real jobs board, showing only this project; new jobs join it. */
export function RoadmapProjectJobsTab({ name }: { name: string }) {
  return <RoadmapJobsBoard project={name} subheader={<ProjectNav name={name} />} />;
}
