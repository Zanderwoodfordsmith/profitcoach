/**
 * Roadmap constants and types, safe for the browser (database access stays in core.ts).
 */

import type { JobRecurrence } from "./recurrence";
import type { Department } from "./projectTypes";

/**
 * Workflow order: todo -> up_next -> in_progress -> review -> done -> live.
 * Review = built, waiting for Zander to check it on 3002. done (shown as
 * "Ready") = he has checked it, waiting for the next ship. Live = shipped,
 * coaches have it. (No staging step since 23 Nov 2026; the database still
 * accepts the old "staged" value.) Ideas sit outside the flow: evaluate (new,
 * not scored or decided), parked (good one day, not now), vetoed (decided
 * against for now, kept as a log). "Blocked" is not a status — a job is blocked
 * when blocked_by is set, shown as a red flag on the card.
 */
export const ROADMAP_STATUSES = [
  "todo",
  "up_next",
  "in_progress",
  "review",
  "done",
  "live",
  "evaluate",
  "parked",
  "vetoed",
] as const;

export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];

export const ROADMAP_VISIBILITIES = ["internal", "members"] as const;

export type RoadmapVisibility = (typeof ROADMAP_VISIBILITIES)[number];

/**
 * Where a job shows up in the app (free text in the DB; keep these as the
 * working set). Since 28 Oct the backlog is sorted by these places, and only
 * work with an end is a project. Most effort belongs in Get Clients: lead
 * volume is the limiter.
 */
export const ROADMAP_AREAS = [
  "set-up",
  "ava",
  "get-clients",
  "scripts",
  "keep-clients",
  "academy",
  "platform",
  "bca-funnel",
] as const;

export const ROADMAP_AREA_META: Record<
  string,
  { label: string; hint: string; dot: string; chip: string }
> = {
  "set-up": {
    label: "Done for you",
    hint: "Practice install: Blueprint, website, profile, onboarding",
    dot: "bg-violet-500",
    chip: "bg-violet-100 text-violet-800",
  },
  ava: {
    label: "Ava",
    hint: "Ava for coaches: her look, tools, WhatsApp, voice",
    dot: "bg-indigo-500",
    chip: "bg-indigo-100 text-indigo-800",
  },
  "get-clients": {
    label: "Get Clients",
    hint: "Campaigns, prospects, calls, booking, content, lead gen",
    dot: "bg-sky-500",
    chip: "bg-sky-100 text-sky-800",
  },
  scripts: {
    label: "Scripts",
    hint: "Scripts, BOSS Score Review, proposals, sales videos",
    dot: "bg-cyan-500",
    chip: "bg-cyan-100 text-cyan-800",
  },
  "keep-clients": {
    label: "Keep Clients",
    hint: "Clients, playbooks, client workspace, agreement",
    dot: "bg-emerald-500",
    chip: "bg-emerald-100 text-emerald-800",
  },
  academy: {
    label: "Academy",
    hint: "Community, Classroom, Vault, directory, alerts",
    dot: "bg-rose-400",
    chip: "bg-rose-100 text-rose-800",
  },
  platform: {
    label: "App and ops",
    hint: "Billing, brand, the roadmap, how we ship",
    dot: "bg-amber-500",
    chip: "bg-amber-100 text-amber-800",
  },
  "bca-funnel": {
    label: "BCA website and funnel",
    hint: "BCA's own website, sales pitch, explainers and member agreement",
    dot: "bg-blue-600",
    chip: "bg-blue-100 text-blue-800",
  },
};

/** Impact and ease are scored 1 (low) to 5 (high). */
export const ROADMAP_SCORES = [1, 2, 3, 4, 5] as const;

/**
 * Impact: how much better this makes BCA. 5 = a big move on any one of
 * coach results (calls, clients), cash (sales, upgrades, keeping members),
 * member happiness, or Zander's time (less manual work, more automated).
 */
export const ROADMAP_IMPACT_HINT =
  "Coach results, cash, member happiness or less work for Zander";

/**
 * Ease: time until it's live, counting Zander's review and anyone else it
 * needs. 5 = one prompt, built and checked in under an hour. 4 = half a day.
 * 3 = a day or two. 2 = about a week. 1 = over a week, or waiting on others.
 */
export const ROADMAP_EASE_HINT =
  "5 under an hour · 4 half a day · 3 a day or two · 2 a week · 1 longer";

/** Short names shown beside the number. */
export const ROADMAP_EASE_LEVELS: Record<number, string> = {
  5: "Under an hour",
  4: "Half a day",
  3: "A day or two",
  2: "A week",
  1: "Longer",
};

export const ROADMAP_IMPACT_LEVELS: Record<number, string> = {
  5: "Huge",
  4: "Big",
  3: "Medium",
  2: "Small",
  1: "Tiny",
};

/** Display form of a job number, e.g. 12 -> "#12" (support uses SUP-0410). */
export function formatRoadmapJobNumber(n: number): string {
  return `#${n}`;
}

/** Reads "#12", "BLD-0012", "BLD-12", "bld 12", "build 12" or "12" as 12. */
export function parseRoadmapJobNumber(ref: string): number | null {
  const m = ref.trim().match(/^(?:(?:bld|build|job)?[\s#-]*)?0*(\d{1,9})$/i);
  return m ? Number(m[1]) : null;
}

export type RoadmapChecklistItem = {
  id: string;
  text: string;
  done: boolean;
};

export type RoadmapCommentReply = {
  id: string;
  text: string;
  author: string | null;
  created_at: string;
};

export type RoadmapComment = RoadmapCommentReply & {
  edited_at?: string | null;
  replies?: RoadmapCommentReply[];
};

/** Reference image (design ref, screenshot) stored in the roadmap-images bucket. */
export type RoadmapJobImage = {
  id: string;
  /** Storage object path inside the bucket, e.g. "{jobId}/{uuid}.png". */
  path: string;
  /** Public URL — what the UI renders and a builder agent fetches. */
  url: string;
  name: string;
  created_at: string;
};

/**
 * Who a job is for (11 Dec): one name from the team. Names, not logins: Alex and
 * Jan Christian (Delta IQ) share one admin login.
 */
export const TEAM_MEMBERS = ["Zander", "Pam", "Jesse", "Jay", "Alex", "Jan Christian"] as const;
export type TeamMember = (typeof TEAM_MEMBERS)[number];
export function isTeamMember(v: unknown): v is TeamMember {
  return typeof v === "string" && (TEAM_MEMBERS as readonly string[]).includes(v);
}

export type RoadmapJob = {
  /** Who it's for (one of TEAM_MEMBERS), if anyone. */
  assignee?: string | null;
  /** The day it's planned for on the Planner (YYYY-MM-DD). */
  planned_on?: string | null;
  /** Start time that day ("HH:MM:SS" from Postgres), for the Planner's hour grid. */
  planned_time?: string | null;
  /** Length of the block on the grid, in minutes (30 if not set). */
  planned_minutes?: number | null;
  /** Repeats on set days (see lib/roadmap/recurrence); null = once. */
  recurrence?: JobRecurrence | null;
  /** Its project's department, added by the admin API (not a column on the job). */
  department?: Department | null;
  /** The job this one sits under, if it's a sub job. */
  parent_id?: string | null;
  id: string;
  job_number: number;
  title: string;
  notes: string | null;
  /** What finished looks like; the line Review checks against. */
  done_when: string | null;
  area: string;
  status: RoadmapStatus;
  blocked_by: string | null;
  app_path: string | null;
  /** The coach it's about (a profile id), picked in New job. */
  coach_id?: string | null;
  /** The Support chat it was made on (16 Dec): pinned there until it's done. */
  support_ticket_id?: string | null;
  visibility: RoadmapVisibility;
  /** Groups jobs under one piece of work, e.g. "Blueprint". Free text. */
  project: string | null;
  /** Waiting costs money or risk: jumps the queue whatever its scores. */
  urgent: boolean;
  /** Claude can build and check it in under 15 minutes, nothing waiting on Zander first. */
  quick_win: boolean;
  /** 1-5, null until scored. See ROADMAP_IMPACT_HINT. */
  impact: number | null;
  /** 1-5, null until scored. See ROADMAP_EASE_HINT. */
  ease: number | null;
  checklist: RoadmapChecklistItem[];
  comments: RoadmapComment[];
  images: RoadmapJobImage[];
  sort_order: number;
  created_at: string;
  updated_at: string;
  /** Claude working on the card in the cloud: queued, working, done or failed. */
  agent_status: RoadmapAgentStatus | null;
  /** The branch Claude pushed, e.g. claude/job-35. */
  agent_branch: string | null;
  agent_session_url: string | null;
  /** Progress lines, oldest first. */
  agent_log: RoadmapAgentLogLine[];
  /** Last commit Claude pushed, and the last one 3002 pulled in. */
  agent_head_sha: string | null;
  agent_applied_sha: string | null;
  agent_applied_at: string | null;
  /** Why 3002 couldn't pull the change in, if it couldn't. */
  agent_pull_error: string | null;
};

export type RoadmapAgentStatus = "queued" | "working" | "done" | "failed";

export type RoadmapAgentLogLine = { at: string; text: string; by?: "claude" | "app" };
