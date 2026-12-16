"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import type { CreateRoadmapJobInput } from "@/lib/roadmap/core";
import { isClosedStage, type RoadmapProject } from "@/lib/roadmap/projectTypes";
import { ROADMAP_AREAS, type RoadmapJob } from "@/lib/roadmap/types";
import { jobCoachOnScreen } from "./jobCoachOnScreen";
import { NewJobComposer } from "./NewJobComposer";
import { ROADMAP_JOB_ADDED_EVENT, roadmapAuthHeaders } from "./useRoadmapData";

const NOTE_MS = 6_000;

/** The page someone was on, for the job's Page link. Not the roadmap itself. */
function currentPage(): string | null {
  const { pathname, search } = window.location;
  return pathname.startsWith("/admin/roadmap") ? null : `${pathname}${search}`.slice(0, 300);
}

/** The New job form over whatever page you're on (JobHotkey). Admins only. */
export function JobCapture({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, profileLoading } = useDashboardProfile();
  const isAdmin = profile?.role === "admin";
  const [projects, setProjects] = useState<string[]>([]);
  const [added, setAdded] = useState<RoadmapJob | null>(null);

  useEffect(() => {
    if (open && !profileLoading && !isAdmin) onClose();
  }, [open, profileLoading, isAdmin, onClose]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    let cancelled = false;
    void (async () => {
      const headers = await roadmapAuthHeaders();
      const res = headers ? await fetch("/api/admin/roadmap/projects", { headers }).catch(() => null) : null;
      const body = res?.ok ? ((await res.json().catch(() => null)) as { projects?: RoadmapProject[] } | null) : null;
      if (cancelled || !body?.projects) return;
      setProjects(body.projects.filter((p) => !isClosedStage(p.stage)).map((p) => p.name).sort((a, b) => a.localeCompare(b)));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isAdmin]);

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [added]);

  const create = useCallback(async (input: CreateRoadmapJobInput): Promise<boolean> => {
    const headers = await roadmapAuthHeaders();
    if (!headers) return false;
    // The bottom of its column, as Add job does on the board.
    const lane = await fetch(`/api/admin/roadmap?status=${input.status ?? "todo"}`, { headers }).catch(() => null);
    const inLane = lane?.ok ? (((await lane.json().catch(() => null)) as { jobs?: RoadmapJob[] } | null)?.jobs ?? []) : [];
    const res = await fetch("/api/admin/roadmap", {
      method: "POST",
      headers,
      body: JSON.stringify({ ...input, sortOrder: Math.max(0, ...inLane.map((j) => j.sort_order)) + 1 }),
    }).catch(() => null);
    const body = res?.ok ? ((await res.json().catch(() => null)) as { job?: RoadmapJob } | null) : null;
    if (!body?.job) return false;
    setAdded(body.job);
    window.dispatchEvent(new CustomEvent(ROADMAP_JOB_ADDED_EVENT));
    return true;
  }, []);

  if (!isAdmin) return null;
  return (
    <>
      {open ? (
        <NewJobComposer
          areas={[...ROADMAP_AREAS]}
          projects={projects}
          defaultArea="get-clients"
          defaultProject={null}
          page={currentPage()}
          defaultCoachId={jobCoachOnScreen()}
          onCreate={create}
          onClose={onClose}
        />
      ) : null}
      {added && !open ? (
        <div role="status" className="fixed left-1/2 top-4 z-[600] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm shadow-xl">
          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
          <span className="min-w-0 truncate text-slate-700">
            <span className="font-medium text-slate-900">Job {added.job_number} added:</span> {added.title}
          </span>
          <Link href={`/admin/roadmap/jobs/${added.job_number}`} onClick={() => setAdded(null)} className="shrink-0 font-medium text-sky-700 hover:underline">
            Open
          </Link>
          <button type="button" onClick={() => setAdded(null)} aria-label="Dismiss" className="shrink-0 rounded-full p-0.5 text-slate-400 transition hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </>
  );
}
