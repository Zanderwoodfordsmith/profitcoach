import { DEPARTMENTS, PERSONAL_DEPARTMENT, type Department } from "@/lib/roadmap/projectTypes";
import type { RoadmapJob } from "@/lib/roadmap/types";

/**
 * Departments (job 306, 11 Dec): Acquisition (BCA winning coaches), Product
 * (the Profit Coach app), Client Success (work for coaches) and Personal
 * (Zander's own; the admin API leaves those out for everyone else).
 * A project's own department wins; without one it's guessed from the name.
 */
export const ROADMAP_SPACES = DEPARTMENTS;
export type RoadmapSpace = Department;

/** The departments this viewer may pick or see: Personal only for Zander. */
export function visibleSpaces(canSeePersonal: boolean): RoadmapSpace[] {
  return ROADMAP_SPACES.filter((d) => canSeePersonal || d !== PERSONAL_DEPARTMENT);
}

/** Group heading tags in the brand blues, dark to light, grey for Operations, teal for Personal (11 Dec). */
export const SPACE_TAG: Record<RoadmapSpace, string> = {
  Acquisition: "bg-[#062649] text-white",
  Product: "bg-[#1a8fd4] text-white",
  "Client Success": "bg-sky-100 text-[#0c5290]",
  Operations: "bg-slate-200 text-slate-800",
  Personal: "bg-teal-100 text-teal-800",
};

export function projectSpace(name: string | null | undefined, department?: Department | null): RoadmapSpace {
  if (department) return department;
  if (name === "BCA website and funnel") return "Acquisition";
  if (name === "Paul Swift website" || name === "John McCarthy website") return "Client Success";
  return "Product";
}

export function jobSpace(job: Pick<RoadmapJob, "area" | "project" | "department">): RoadmapSpace {
  if (job.department) return job.department;
  if (job.area === "bca-funnel") return "Acquisition";
  return projectSpace(job.project);
}
