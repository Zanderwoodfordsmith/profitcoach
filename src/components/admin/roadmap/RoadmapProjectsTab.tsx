"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Check, CircleDashed, Columns3, Lock, Plus, Rows3, ScatterChart, Shapes, SignalHigh } from "lucide-react";
import { FilterSlidersIcon } from "@/components/icons/FilterSlidersIcon";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import { buttonClass } from "@/components/ui/Button";
import { LessonImportTabs } from "@/components/admin/LessonImportTabs";
import { StickyPageHeader } from "@/components/layout/StickyPageHeader";
import { NewProjectSheet } from "./NewProjectSheet";
import {
  CLOSED_OPTIONS,
  PROJECT_GROUP_OPTIONS,
  RoadmapProjectsView,
  type ClosedWindow,
  type ProjectsGroup,
  type ProjectsShow,
} from "./RoadmapProjectsView";
import { ROADMAP_SPACES, visibleSpaces, type RoadmapSpace } from "./spaces";
import { PERSONAL_DEPARTMENT } from "@/lib/roadmap/projectTypes";
import { useDismiss, ViewToggle } from "./roadmapUi";
import { projectHref, roadmapAuthHeaders, useRoadmapData } from "./useRoadmapData";

const SHOW_KEY = "roadmap-projects-show";
const FILTER_KEY = "roadmap-projects-filter";
const GROUP_KEY = "roadmap-projects-group";
const GROUP_ICONS: Record<ProjectsGroup, typeof Shapes> = { department: Shapes, status: CircleDashed, priority: SignalHigh };

type ProjectsFilter = { departments: RoadmapSpace[]; closed: ClosedWindow };

/** The Filter menu's picks from last time on this browser: every department, all closed projects. */
function readFilter(): ProjectsFilter {
  try {
    const raw = JSON.parse(window.localStorage.getItem(FILTER_KEY) ?? "null") as Partial<ProjectsFilter> | null;
    return {
      departments: (raw?.departments ?? []).filter((d): d is RoadmapSpace => (ROADMAP_SPACES as readonly string[]).includes(d)),
      closed: CLOSED_OPTIONS.some((o) => o.key === raw?.closed) ? raw!.closed! : "all",
    };
  } catch {
    return { departments: [], closed: "all" };
  }
}

function readGroup(): ProjectsGroup {
  try {
    const v = window.localStorage.getItem(GROUP_KEY);
    return PROJECT_GROUP_OPTIONS.some((o) => o.key === v) ? (v as ProjectsGroup) : "department";
  } catch {
    return "department";
  }
}

function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Remembering the picks is only a convenience.
  }
}

/** Product → Projects: every project as a list, a board by stage, on the impact and ease grid, or on the 12-week timeline. */
export function RoadmapProjectsTab() {
  const router = useRouter();
  const { jobs, error, canSeePersonal, patchJob, reorderJobs, addJob } = useRoadmapData();
  const [creating, setCreating] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [show, setShow] = useState<ProjectsShow>(() => {
    try {
      const stored = typeof window !== "undefined" ? window.localStorage.getItem(SHOW_KEY) : null;
      return stored === "board" || stored === "graph" || stored === "timeline" ? stored : "list";
    } catch {
      return "list";
    }
  });

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeaderHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Filter and Group, remembered on this browser like the view below.
  const [filter, setFilter] = useState<ProjectsFilter>(readFilter);
  const changeFilter = (next: ProjectsFilter) => {
    setFilter(next);
    remember(FILTER_KEY, JSON.stringify(next));
  };
  const toggleDepartment = (d: RoadmapSpace) =>
    changeFilter({
      ...filter,
      departments: filter.departments.includes(d) ? filter.departments.filter((x) => x !== d) : [...filter.departments, d],
    });
  const [group, setGroup] = useState<ProjectsGroup>(readGroup);
  const [menu, setMenu] = useState<"filter" | null>(null);
  const menuRef = useDismiss(menu !== null, () => setMenu(null));
  const filterCount = filter.departments.length + (filter.closed === "all" ? 0 : 1);

  const pick = (next: ProjectsShow) => {
    setShow(next);
    try {
      window.localStorage.setItem(SHOW_KEY, next);
    } catch {
      // Remembering the view is only a convenience.
    }
  };

  return (
    <div className="w-full">
      <StickyPageHeader
        rootRef={headerRef}
        title="Projects & Jobs"
        description="Areas hold projects; projects hold jobs. Open a project for its write-up and its jobs."
        tabs={<LessonImportTabs />}
      />
      <div className="mt-5 flex flex-wrap items-center gap-3 border-b border-slate-200/80 pb-4">
        <ViewToggle
          value={show}
          onChange={pick}
          options={[
            { key: "list", label: "List", icon: Rows3 },
            { key: "board", label: "Board", icon: Columns3 },
            { key: "graph", label: "Graph", icon: ScatterChart },
            { key: "timeline", label: "Timeline", icon: CalendarRange },
          ]}
        />
        <div ref={menuRef} className="flex items-center gap-1">
          <div className="relative">
            <TableToolbarButton
              label="Filter"
              aria-haspopup="true"
              aria-expanded={menu === "filter"}
              active={menu === "filter" || filterCount > 0}
              badge={filterCount > 0 ? filterCount : null}
              onClick={() => setMenu((m) => (m === "filter" ? null : "filter"))}
              icon={<FilterSlidersIcon className="h-5 w-5 text-slate-500" />}
            />
            {menu === "filter" ? (
              <div className="absolute left-0 top-full z-[90] mt-1 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.35)]">
                <p className="mb-1 px-2 text-xs font-semibold text-slate-700">Area</p>
                {visibleSpaces(canSeePersonal).map((d) => (
                  <label key={d} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={filter.departments.includes(d)}
                      onChange={() => toggleDepartment(d)}
                      className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-400"
                    />
                    <span className="flex-1">{d}</span>
                    {d === PERSONAL_DEPARTMENT ? <Lock className="h-3.5 w-3.5 text-slate-400" aria-label="Only you can see this" /> : null}
                  </label>
                ))}
                <p className="mb-1 mt-3 border-t border-slate-100 px-2 pt-3 text-xs font-semibold text-slate-700">Show closed projects</p>
                {CLOSED_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={filter.closed === o.key}
                    onClick={() => changeFilter({ ...filter, closed: o.key })}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <span className="flex-1">{o.label}</span>
                    {filter.closed === o.key ? <Check className="h-4 w-4 text-sky-600" aria-hidden /> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {show === "list" ? (
          <div className="flex items-center" title="Group by">
            <ViewToggle
              value={group}
              onChange={(next) => {
                setGroup(next);
                remember(GROUP_KEY, next);
              }}
              options={PROJECT_GROUP_OPTIONS.map((o) => ({ ...o, icon: GROUP_ICONS[o.key] }))}
            />
          </div>
        ) : null}
        <button type="button" onClick={() => setCreating(true)} className={buttonClass("second", "small", "ml-auto")}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          New project
        </button>
      </div>
      {creating ? <NewProjectSheet canSeePersonal={canSeePersonal} onClose={() => setCreating(false)} /> : null}
      {error ? <p className="mt-4 text-sm font-medium text-rose-600">{error}</p> : null}
      {jobs ? (
        <RoadmapProjectsView
          show={show}
          departments={filter.departments}
          closed={filter.closed}
          group={group}
          canSeePersonal={canSeePersonal}
          jobs={jobs}
          onPatchJob={(id, patch) => void patchJob(id, patch)}
          onReorderJobs={(ordered) => void reorderJobs(ordered)}
          onAddJob={(project, title, area, sortOrder) => addJob(project, title, { area, sortOrder })}
          stickyTop={headerHeight}
          authHeaders={roadmapAuthHeaders}
          onOpenProject={(name) => router.push(projectHref(name))}
        />
      ) : (
        <p className="py-10 text-sm text-slate-500">Loading projects…</p>
      )}
    </div>
  );
}
