import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { PERSONAL_DEPARTMENT, type Department } from "./projectTypes";
import type { RoadmapJob } from "./types";

/**
 * Personal projects (11 Dec): Zander's own. Every admin API that hands out
 * roadmap data drops them, and their jobs and updates, for anyone else,
 * Pam and other admins included. Set ROADMAP_PERSONAL_EMAILS to change who.
 */
const DEFAULT_EMAILS = ["zander@businesscoachacademy.com"];

function personalEmails(): string[] {
  const raw = process.env.ROADMAP_PERSONAL_EMAILS?.trim();
  if (!raw) return DEFAULT_EMAILS;
  return raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/** True only for Zander (by sign-in email). Fails closed. */
export async function canSeePersonal(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    const email = data.user?.email?.trim().toLowerCase();
    return Boolean(email && personalEmails().includes(email));
  } catch {
    return false;
  }
}

/** Every saved project's department, by name. */
export async function projectDepartments(): Promise<Map<string, Department>> {
  const { data, error } = await supabaseAdmin.from("roadmap_projects").select("name, department").not("department", "is", null);
  if (error) throw new Error(`projectDepartments: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.name as string, r.department as Department]));
}

export async function personalProjectNames(): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin.from("roadmap_projects").select("name").eq("department", PERSONAL_DEPARTMENT);
  if (error) throw new Error(`personalProjectNames: ${error.message}`);
  return new Set((data ?? []).map((r) => r.name as string));
}

/** Jobs with their project's department added, and Personal ones taken out unless the viewer is Zander. */
export async function jobsForViewer(jobs: RoadmapJob[], seePersonal: boolean): Promise<RoadmapJob[]> {
  const departments = await projectDepartments();
  return jobs
    .map((j) => ({ ...j, department: j.project ? (departments.get(j.project) ?? null) : null }))
    .filter((j) => seePersonal || j.department !== PERSONAL_DEPARTMENT);
}

/** Whether this job belongs to a Personal project the viewer may not see. */
export async function jobHiddenFrom(job: Pick<RoadmapJob, "project"> | null, seePersonal: boolean): Promise<boolean> {
  if (seePersonal || !job?.project) return false;
  return (await personalProjectNames()).has(job.project);
}
