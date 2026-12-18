/** A roadmap project's own fields (table roadmap_projects); its jobs are roadmap_jobs with project = name. */
/**
 * Project statuses, as in Linear (11 Dec): Backlog, Planned, In Progress, Completed, Canceled.
 * The stored values now, next and done are older names kept so nothing breaks:
 * now = In Progress, next = Planned, done = Completed. Menu and board order.
 */
export const PROJECT_STAGES = ["backlog", "next", "now", "done", "canceled"] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

export const PROJECT_STAGE_META: Record<ProjectStage, { label: string; hint: string }> = {
  backlog: { label: "Backlog", hint: "Ideas with an end, not planned yet." },
  next: { label: "Planned", hint: "Up after what's in progress. Small jobs here are fine." },
  now: { label: "In Progress", hint: "Being built. Overnight work comes from here first." },
  done: { label: "Completed", hint: "Finished." },
  canceled: { label: "Canceled", hint: "Stopped. Kept for the record." },
};

/**
 * Every job about one coach (18 Dec): a promise in their Support chat, a document
 * to check, a campaign to switch on. Product projects keep work built for everyone.
 */
export const MEMBER_WORK_PROJECT = "Member work";

/** Lists put what's moving first: In Progress, Planned, Backlog, then the closed ones. */
export const PROJECT_LIST_ORDER: ProjectStage[] = ["now", "next", "backlog", "done", "canceled"];

/** Completed and Canceled projects are closed ("Show closed projects"). */
export function isClosedStage(stage: ProjectStage): boolean {
  return stage === "done" || stage === "canceled";
}

/** Areas (11 Dec; Operations added the same day). Personal is Zander's own: other admins never get those projects or their jobs. */
export const DEPARTMENTS = ["Acquisition", "Product", "Client Success", "Operations", "Personal"] as const;
export type Department = (typeof DEPARTMENTS)[number];
export const PERSONAL_DEPARTMENT: Department = "Personal";
export function isDepartment(v: unknown): v is Department {
  return typeof v === "string" && (DEPARTMENTS as readonly string[]).includes(v);
}

/** An area's own page (table roadmap_areas, 11 Dec): its write-up. */
export type RoadmapArea = {
  name: Department;
  brief: string | null;
  updated_at: string | null;
  /** Area score (16 Dec): 0–10, scored on the Areas wheel. */
  score: number | null;
  /** Share of the wheel in %; null = equal shares. */
  weight: number | null;
  score_updated_at: string | null;
};

/** Priority, as in Linear (11 Dec): Urgent, then High, Medium, Low. Null is No priority. */
export const PROJECT_PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type ProjectPriority = (typeof PROJECT_PRIORITIES)[number];
export const PROJECT_PRIORITY_LABEL: Record<ProjectPriority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};
export function isProjectPriority(v: unknown): v is ProjectPriority {
  return typeof v === "string" && (PROJECT_PRIORITIES as readonly string[]).includes(v);
}

export type RoadmapProject = {
  name: string;
  stage: ProjectStage;
  goal: string | null;
  impact: number | null;
  ease: number | null;
  /** Loose start and target, as YYYY-MM-DD (the timeline shows weeks). */
  start_on: string | null;
  target_on: string | null;
  sort_order: number;
  updated_at: string;
  /** Initiatives were retired on 11 Dec (Areas took their place); the column stays, unused. */
  initiative_id: string | null;
  /** The write-up on the project's own page (markdown). */
  brief: string | null;
  /** When it was closed (Completed or Canceled; null while open): for "Show closed projects". */
  done_at?: string | null;
  /** Set on the project; null means guessed from its name (see projectSpace). */
  department?: Department | null;
  /** Null is No priority. */
  priority?: ProjectPriority | null;
};

/** How a project is going, from its latest update; "missing" when there's been none for a week. */
export const PROJECT_HEALTHS = ["on_track", "at_risk", "off_track"] as const;
export type ProjectHealth = (typeof PROJECT_HEALTHS)[number];
export type ProjectHealthShown = ProjectHealth | "missing";
export const UPDATE_STALE_DAYS = 7;

export const PROJECT_HEALTH_META: Record<ProjectHealthShown, { label: string; dot: string; chip: string }> = {
  on_track: { label: "On track", dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-800" },
  at_risk: { label: "At risk", dot: "bg-amber-400", chip: "bg-amber-50 text-amber-800" },
  off_track: { label: "Off track", dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700" },
  missing: { label: "No update this week", dot: "bg-slate-300", chip: "bg-slate-100 text-slate-600" },
};

export function isProjectHealth(v: unknown): v is ProjectHealth {
  return typeof v === "string" && (PROJECT_HEALTHS as readonly string[]).includes(v);
}

export type RoadmapProjectUpdate = {
  id: string;
  project: string;
  health: ProjectHealth;
  body: string | null;
  author_name: string | null;
  created_at: string;
};

/** A project's health: its latest update, unless that's over a week old (or there isn't one). */
export function healthOf(latest: RoadmapProjectUpdate | undefined, now = Date.now()): ProjectHealthShown {
  if (!latest) return "missing";
  const age = now - Date.parse(latest.created_at);
  return age > UPDATE_STALE_DAYS * 86_400_000 ? "missing" : latest.health;
}

export function isProjectStage(v: unknown): v is ProjectStage {
  return typeof v === "string" && (PROJECT_STAGES as readonly string[]).includes(v);
}

/** Ease for a whole project: how soon all of it could be live (jobs use smaller steps). */
export const PROJECT_EASE_LEVELS: Record<number, string> = {
  5: "Days",
  4: "About a week",
  3: "2 to 3 weeks",
  2: "A month or two",
  1: "Longer",
};
