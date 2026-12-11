import { supabaseAdmin } from "@/lib/supabaseAdmin";

import {
  isClosedStage,
  isDepartment,
  isProjectHealth,
  isProjectPriority,
  isProjectStage,
  type RoadmapProject,
  type RoadmapProjectUpdate,
} from "./projectTypes";

export { PROJECT_STAGE_META, PROJECT_STAGES, isProjectStage, type ProjectStage, type RoadmapProject } from "./projectTypes";

const COLUMNS = "name, stage, goal, impact, ease, start_on, target_on, sort_order, updated_at, initiative_id, brief, done_at, department, priority";

export async function listRoadmapProjects(): Promise<RoadmapProject[]> {
  const { data, error } = await supabaseAdmin.from("roadmap_projects").select(COLUMNS).order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as RoadmapProject[];
}

export type ProjectPatch = Partial<Pick<RoadmapProject, "stage" | "goal" | "impact" | "ease" | "start_on" | "target_on" | "sort_order" | "brief" | "department" | "priority">>;

function score(v: unknown): number | null | undefined {
  if (v === null) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
}

function day(v: unknown): string | null | undefined {
  if (v === null || v === "") return null;
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

/** Keeps only valid fields; a project row is created the first time it's saved. */
export function cleanProjectPatch(body: Record<string, unknown>): ProjectPatch {
  const out: ProjectPatch = {};
  if (isProjectStage(body.stage)) out.stage = body.stage;
  if (isDepartment(body.department)) out.department = body.department;
  if (body.priority === null || isProjectPriority(body.priority)) out.priority = body.priority;
  if (typeof body.goal === "string" || body.goal === null) out.goal = typeof body.goal === "string" ? body.goal.trim().slice(0, 200) || null : null;
  for (const k of ["impact", "ease"] as const) {
    if (k in body) {
      const v = score(body[k]);
      if (v !== undefined) out[k] = v;
    }
  }
  for (const k of ["start_on", "target_on"] as const) {
    if (k in body) {
      const v = day(body[k]);
      if (v !== undefined) out[k] = v;
    }
  }
  if (Number.isInteger(body.sort_order)) out.sort_order = body.sort_order as number;
  if (typeof body.brief === "string" || body.brief === null) out.brief = typeof body.brief === "string" ? body.brief.slice(0, 50_000) || null : null;
  return out;
}

/** A brand-new project (New project sheet). Refuses a name that's already a project or on a job. */
export async function createRoadmapProject(name: string, patch: ProjectPatch): Promise<RoadmapProject> {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new Error("Give the project a name.");
  const [{ data: row }, { data: job }] = await Promise.all([
    supabaseAdmin.from("roadmap_projects").select("name").eq("name", clean).maybeSingle(),
    supabaseAdmin.from("roadmap_jobs").select("id").eq("project", clean).limit(1).maybeSingle(),
  ]);
  if (row || job) throw new Error(`There's already a project called ${clean}.`);
  const { data, error } = await supabaseAdmin
    .from("roadmap_projects")
    .insert({ ...patch, name: clean })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as RoadmapProject;
}

export async function saveRoadmapProject(name: string, patch: ProjectPatch): Promise<RoadmapProject> {
  const now = new Date().toISOString();
  // Closing (Completed or Canceled) stamps the day; reopening clears it. Closed to closed keeps the first day.
  let doneAt: { done_at: string | null } | null = null;
  if (patch.stage) {
    const { data: current } = await supabaseAdmin.from("roadmap_projects").select("stage").eq("name", name).maybeSingle();
    const wasClosed = isProjectStage(current?.stage) && isClosedStage(current.stage);
    if (isClosedStage(patch.stage) && !wasClosed) doneAt = { done_at: now };
    if (!isClosedStage(patch.stage)) doneAt = { done_at: null };
  }
  const { data, error } = await supabaseAdmin
    .from("roadmap_projects")
    .upsert({ name, ...patch, ...doneAt, updated_at: now }, { onConflict: "name" })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as RoadmapProject;
}

const UPDATE_COLUMNS = "id, project, health, body, author_name, created_at";

/** The updates of one or more projects, newest first. */
export async function listProjectUpdates(projects: string[]): Promise<RoadmapProjectUpdate[]> {
  const { data, error } = await supabaseAdmin
    .from("roadmap_project_updates")
    .select(UPDATE_COLUMNS)
    .in("project", projects)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as RoadmapProjectUpdate[];
}

/** Every project's latest update, for the health dots. */
export async function latestProjectUpdates(): Promise<RoadmapProjectUpdate[]> {
  const { data, error } = await supabaseAdmin
    .from("roadmap_project_updates")
    .select(UPDATE_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  return ((data ?? []) as RoadmapProjectUpdate[]).filter((u) => (seen.has(u.project) ? false : (seen.add(u.project), true)));
}

export async function addProjectUpdate(
  project: string,
  body: Record<string, unknown>,
  authorId: string,
): Promise<RoadmapProjectUpdate> {
  if (!isProjectHealth(body.health)) throw new Error("Pick on track, at risk or off track.");
  const { data: author } = await supabaseAdmin
    .from("profiles")
    .select("full_name, first_name")
    .eq("id", authorId)
    .maybeSingle();
  const { data, error } = await supabaseAdmin
    .from("roadmap_project_updates")
    .insert({
      project: project.slice(0, 200),
      health: body.health,
      body: typeof body.body === "string" ? body.body.trim().slice(0, 10_000) || null : null,
      author_id: authorId,
      author_name: author?.first_name || author?.full_name || null,
    })
    .select(UPDATE_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as RoadmapProjectUpdate;
}
