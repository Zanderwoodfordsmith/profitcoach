"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseClient } from "@/lib/supabaseClient";
import type { RoadmapProject, RoadmapProjectUpdate } from "@/lib/roadmap/projectTypes";
import type { RoadmapJob } from "@/lib/roadmap/types";
import type { CreateRoadmapJobInput } from "@/lib/roadmap/core";

/** Sent when a job is added from the J shortcut, so an open board shows it at once. */
export const ROADMAP_JOB_ADDED_EVENT = "roadmap-job-added";

/** Signed-in admin headers for the roadmap API, or null when signed out. */
export async function roadmapAuthHeaders(): Promise<Record<string, string> | null> {
  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  if (!session?.access_token) return null;
  return { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` };
}

/**
 * Adds a job at the bottom of its column, as Add job does on the board, and
 * tells an open board (and an open Support chat) at once. Null if it didn't save.
 */
export async function addRoadmapJob(input: CreateRoadmapJobInput): Promise<RoadmapJob | null> {
  const headers = await roadmapAuthHeaders();
  if (!headers) return null;
  const lane = await fetch(`/api/admin/roadmap?status=${input.status ?? "todo"}`, { headers }).catch(() => null);
  const inLane = lane?.ok ? (((await lane.json().catch(() => null)) as { jobs?: RoadmapJob[] } | null)?.jobs ?? []) : [];
  const res = await fetch("/api/admin/roadmap", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...input, sortOrder: Math.max(0, ...inLane.map((j) => j.sort_order)) + 1 }),
  }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as { job?: RoadmapJob } | null) : null;
  if (!body?.job) return null;
  window.dispatchEvent(new CustomEvent(ROADMAP_JOB_ADDED_EVENT));
  return body.job;
}

/** A project row with nothing saved yet (its name only appears on jobs). */
export function blankProject(name: string): RoadmapProject {
  return {
    name,
    stage: "next",
    goal: null,
    impact: null,
    ease: null,
    start_on: null,
    target_on: null,
    sort_order: 999,
    updated_at: "",
    initiative_id: null,
    brief: null,
  };
}

/** Jobs and projects for the Areas and Projects pages, with saves that show at once. */
export function useRoadmapData() {
  const [jobs, setJobs] = useState<RoadmapJob[] | null>(null);
  const [projects, setProjects] = useState<RoadmapProject[] | null>(null);
  /** Each project's latest update, by project name (for health). */
  const [latest, setLatest] = useState<Map<string, RoadmapProjectUpdate>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  /** Only Zander: the projects API says whether this viewer gets the Personal department. */
  const [canSeePersonal, setCanSeePersonal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await roadmapAuthHeaders();
      if (!headers || cancelled) return;
      const get = async <T,>(url: string): Promise<T | null> => {
        const res = await fetch(url, { headers }).catch(() => null);
        return res?.ok ? ((await res.json().catch(() => null)) as T | null) : null;
      };
      const [j, p, u] = await Promise.all([
        get<{ jobs: RoadmapJob[] }>("/api/admin/roadmap"),
        get<{ projects: RoadmapProject[]; personal?: boolean }>("/api/admin/roadmap/projects"),
        get<{ updates: RoadmapProjectUpdate[] }>("/api/admin/roadmap/projects/updates"),
      ]);
      if (cancelled) return;
      if (!j || !p) setError("Could not load the roadmap. Refresh to try again.");
      setJobs(j?.jobs ?? []);
      setProjects(p?.projects ?? []);
      setCanSeePersonal(p?.personal === true);
      setLatest(new Map((u?.updates ?? []).map((x) => [x.project, x])));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveProject = useCallback(async (name: string, patch: Partial<RoadmapProject>) => {
    setProjects((prev) => {
      const list = prev ?? [];
      return list.some((p) => p.name === name)
        ? list.map((p) => (p.name === name ? { ...p, ...patch } : p))
        : [...list, { ...blankProject(name), ...patch }];
    });
    const headers = await roadmapAuthHeaders();
    if (!headers) return;
    const res = await fetch("/api/admin/roadmap/projects", { method: "PATCH", headers, body: JSON.stringify({ name, ...patch }) }).catch(() => null);
    if (!res?.ok) setError("That change didn't save. Refresh and try again.");
  }, []);

  /** A new job in a project (quick add on a project or the Planner), as To do. Null if it didn't save. */
  const addJob = useCallback(async (project: string, title: string, extra?: { assignee?: string | null; plannedOn?: string | null; plannedTime?: string | null; plannedMinutes?: number | null; sortOrder?: number; area?: string }): Promise<RoadmapJob | null> => {
    const headers = await roadmapAuthHeaders();
    if (!headers) return null;
    const res = await fetch("/api/admin/roadmap", { method: "POST", headers, body: JSON.stringify({ title, project, status: "todo", ...extra }) }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { job?: RoadmapJob } | null;
    if (!res?.ok || !body?.job) return null;
    setJobs((prev) => [...(prev ?? []), body.job!]);
    return body.job;
  }, []);

  /** Planner changes (11 Dec): owner, planned day and time, status. Shown at once, then saved. */
  const patchJob = useCallback(
    async (
      id: string,
      patch: {
        assignee?: string | null;
        plannedOn?: string | null;
        plannedTime?: string | null;
        plannedMinutes?: number | null;
        status?: RoadmapJob["status"];
        impact?: number | null;
        ease?: number | null;
      },
    ) => {
      setJobs(
        (prev) =>
          prev?.map((j) =>
            j.id === id
              ? {
                  ...j,
                  ...(patch.assignee !== undefined ? { assignee: patch.assignee } : {}),
                  ...(patch.plannedOn !== undefined ? { planned_on: patch.plannedOn } : {}),
                  ...(patch.plannedOn === null ? { planned_time: null } : {}),
                  ...(patch.plannedTime !== undefined ? { planned_time: patch.plannedTime } : {}),
                  ...(patch.plannedMinutes !== undefined ? { planned_minutes: patch.plannedMinutes } : {}),
                  ...(patch.status ? { status: patch.status } : {}),
                  ...(patch.impact !== undefined ? { impact: patch.impact } : {}),
                  ...(patch.ease !== undefined ? { ease: patch.ease } : {}),
                }
              : j,
          ) ?? prev,
      );
      const headers = await roadmapAuthHeaders();
      const res = headers
        ? await fetch(`/api/admin/roadmap/${id}`, { method: "PATCH", headers, body: JSON.stringify(patch) }).catch(() => null)
        : null;
      if (!res?.ok) setError("That change didn't save. Refresh and try again.");
    },
    [],
  );

  /** A job's status from the Projects list (11 Dec): shown at once, then saved. */
  const setJobStatus = useCallback(async (id: string, status: RoadmapJob["status"]) => {
    setJobs((prev) => prev?.map((j) => (j.id === id ? { ...j, status } : j)) ?? prev);
    const headers = await roadmapAuthHeaders();
    const res = headers
      ? await fetch(`/api/admin/roadmap/${id}`, { method: "PATCH", headers, body: JSON.stringify({ status }) }).catch(() => null)
      : null;
    if (!res?.ok) setError("That status didn't save. Refresh and try again.");
  }, []);

  /** A project's jobs in a new order (dragged in an open project row, 16 Dec): numbered 1, 2, 3… Shown at once, then saved. */
  const reorderJobs = useCallback(async (ordered: RoadmapJob[]) => {
    const order = new Map(ordered.map((j, i) => [j.id, i + 1]));
    const changed = ordered.filter((j) => j.sort_order !== order.get(j.id)).map((j) => j.id);
    if (!changed.length) return;
    setJobs((prev) => prev?.map((j) => (order.has(j.id) ? { ...j, sort_order: order.get(j.id)! } : j)) ?? prev);
    const headers = await roadmapAuthHeaders();
    if (!headers) return;
    const results = await Promise.all(
      changed.map((id) =>
        fetch(`/api/admin/roadmap/${id}`, { method: "PATCH", headers, body: JSON.stringify({ sortOrder: order.get(id) }) }).catch(() => null),
      ),
    );
    if (results.some((r) => !r?.ok)) setError("That order didn't save. Refresh and try again.");
  }, []);

  /** A new update becomes the project's latest straight away. */
  const noteUpdate = useCallback((update: RoadmapProjectUpdate) => {
    setLatest((prev) => new Map(prev).set(update.project, update));
  }, []);

  return { jobs, projects, latest, error, canSeePersonal, saveProject, addJob, patchJob, setJobStatus, reorderJobs, noteUpdate };
}

/** A project's page, or one of its tabs (updates, jobs). */
export function projectHref(name: string, tab?: "updates" | "jobs"): string {
  return `/admin/roadmap/projects/${encodeURIComponent(name)}${tab ? `/${tab}` : ""}`;
}

/** An area's page (Acquisition, Product, Client Success, Personal). */
export function areaHref(name: string): string {
  return `/admin/roadmap/areas/${encodeURIComponent(name)}`;
}

