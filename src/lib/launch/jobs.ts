import { LAUNCH_GROUPS, launchDue, launchGroup, type LaunchMove } from "./launchGroup";

/**
 * Launch Jobs (job 172, 7 Dec): the coach is the project, and everything they
 * need to get launched is a job on it. Every job leads to the last one, Go
 * live. The column is worked out from what's really there (Ava's drafts, the
 * Blueprint, their campaigns), never set by hand. Browser-safe.
 */

export type LaunchJobId = "setup" | "ideal-client" | "voice" | "offer" | "linkedin" | "lists" | "connect" | "existing" | "go-live";

export type LaunchJobColumn = "todo" | "working" | "check" | "coach" | "done";

export const LAUNCH_JOB_COLUMNS: { id: LaunchJobColumn; label: string; hint: string }[] = [
  { id: "todo", label: "To do", hint: "Ready to start: press it and Ava gets going" },
  { id: "working", label: "Working", hint: "Ava is on it. It comes back to Your check by itself" },
  { id: "check", label: "Your check", hint: "Read it, then say Good or tell Ava what to change" },
  { id: "coach", label: "With coach", hint: "They have something to do, or they're checking it" },
  { id: "done", label: "Done", hint: "Nothing left on this one" },
];

export type LaunchJobSpec = {
  id: LaunchJobId;
  title: string;
  /** Where Ava's work on it is kept (launch_job_activity.job_key). */
  scope: string | null;
  /** The written parts that belong to this job, when the page holds more than one job. */
  sections?: string[];
  /** The coach's Blueprint page for it. */
  page?: string;
  /** Not part of every launch: only there when Ava has something on it, or BCA released it and the coach is checking. */
  extra?: boolean;
};

/** In the order they're worked on. */
export const LAUNCH_JOBS: LaunchJobSpec[] = [
  { id: "setup", title: "Set up", scope: null, page: "about" },
  { id: "ideal-client", title: "Ideal Client", scope: "page:market", sections: ["market:options", "market:avatar", "market:pains"], page: "market" },
  // No voice guide job (9 Dec, Zander): About You is all the coach's, and Ava writes the guide for the tools.
  { id: "offer", title: "Offer", scope: "page:offer", page: "offer", extra: true },
  { id: "linkedin", title: "LinkedIn profile", scope: "page:linkedin", page: "linkedin" },
  { id: "lists", title: "Prospect lists", scope: "lead-list", page: "lists" },
  { id: "connect", title: "Connect campaign", scope: "page:campaigns", sections: ["campaigns:messaging"], page: "campaigns" },
  { id: "go-live", title: "Go live", scope: null },
];

/**
 * "Existing connections" isn't one of the four campaigns (28 Nov: it folded into Referral), so it's not a job and
 * Ava doesn't write it for launches. Drafts she wrote before 7 Dec are kept, but nobody is asked to check them.
 */
const RETIRED = new Set(["campaigns:conversation"]);

/** A draft with nothing in it BCA still uses. */
export function onlyRetired(sections: string[]): boolean {
  return sections.length > 0 && sections.every((key) => RETIRED.has(key));
}

export function launchJobSpec(id: string): LaunchJobSpec | null {
  return LAUNCH_JOBS.find((j) => j.id === id) ?? null;
}

export type LaunchJob = {
  id: LaunchJobId;
  title: string;
  column: LaunchJobColumn;
  /** One line on what's next. */
  note: string;
  /** In To do, but an earlier job has to come first. */
  blocked?: boolean;
  /** The message telling the coach is all that's left. */
  send?: boolean;
  /** Ava's last try failed, and why. */
  error?: string;
  /** Back from Ava after BCA's comment: she changed it, or only answered. */
  back?: "changed" | "answered";
};

export type LaunchJobCoach = {
  coach_id: string;
  name: string;
  avatar_url: string | null;
  slug: string | null;
  sending: boolean;
  jobs: LaunchJob[];
};

export type OpenWork = {
  job_key: string;
  kind: string;
  sections: string[];
  /** [Blanks] Ava left for facts nobody has given us, by section. */
  blanks?: Record<string, number>;
  /** Ava wrote no Connect messages: the coach has no commercial achievement to write them from. */
  held?: boolean;
};

/** A Connect draft with no messages in it: Ava's reason for not writing it yet (7 Dec). */
export function connectHeld(sections: { key: string; blocks: { type: string }[] }[]): boolean {
  const connect = sections.find((s) => s.key === "campaigns:messaging");
  return Boolean(connect) && !connect!.blocks.some((b) => b.type === "message");
}

/** What the server knows about one coach, for working out their jobs. */
export type LaunchJobFacts = {
  connect_live: boolean;
  launch_move: LaunchMove | null;
  launch_check_on: string | null;
  linkedin_connected: boolean;
  sales_navigator: boolean | null;
  /** People on their lists checked as a good fit (connections left out); null when not counted. */
  good_people: number | null;
  /** About You is finished. */
  about_done: boolean;
  /** Ava's chain, by step id (avaAuto LAUNCH_CHAIN). */
  chain: Record<string, { state: "released" | "check" | "next" | "waiting"; note: string }>;
  /** Each Blueprint page's column on the Launch table. */
  pages: Record<string, string | undefined>;
  /** Written sections: still to write, with the coach, or done. */
  sections: Record<string, "todo" | "coach" | "done" | undefined>;
  /** Where BCA has released Ava's work (launch_job_activity.job_key). */
  released: string[];
  open: OpenWork[];
  /** By job id, or by scope when Ava is on the whole page. */
  working: Record<string, string>;
  failed: Record<string, string>;
  /** What came of BCA's last comment on each job. */
  back?: Partial<Record<LaunchJobId, "changed" | "answered">>;
};

function shortDay(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** Open work of Ava's that belongs to this job. A message belongs to the first job on its page. */
export function openFor(spec: LaunchJobSpec, open: OpenWork[]): OpenWork[] {
  const first = LAUNCH_JOBS.find((j) => j.scope === spec.scope);
  return open.filter((item) => {
    if (item.job_key !== spec.scope || onlyRetired(item.sections)) return false;
    if (item.kind === "draft") return !spec.sections || item.sections.some((key) => spec.sections!.includes(key)) || (first?.id === spec.id && !ownedElsewhere(spec.scope!, item.sections));
    return first?.id === spec.id;
  });
}

/** Every section of the draft belongs to some job on this page. */
function ownedElsewhere(scope: string, sections: string[]): boolean {
  const owned = new Set(LAUNCH_JOBS.filter((j) => j.scope === scope).flatMap((j) => j.sections ?? []));
  return sections.every((key) => owned.has(key));
}

const CHECK_NOTE: Record<string, string> = {
  draft: "Ava's draft to read",
  answers: "Ava filled in the boxes",
  searches: "Ava's lists to check",
  message: "Message to the coach",
};

/** The goal for a launch: good people across all their lists added together (Zander, 8 Dec). */
export const PEOPLE_GOAL = 1_000;
/** Fewest good people worth switching a campaign on for (Zander, 8 Dec: 200 was very low). */
export const ENOUGH_PEOPLE = 300;

/** Where Ava's lists are once BCA has pressed Good on them (chainState). */
export const LISTS_IMPORTED = "Imported";
export const LISTS_IMPORTING = "Importing now";
export const LISTS_FAILED = "The import failed";

/** Their lists are in: Ava's were imported, or what they already had holds enough checked people. */
function listsIn(f: LaunchJobFacts): boolean {
  const step = f.chain.lists;
  if (step?.state !== "released") return false;
  if (f.connect_live) return true;
  if (step.note === LISTS_IMPORTING || step.note === LISTS_FAILED) return false;
  return step.note === LISTS_IMPORTED || f.good_people === null || f.good_people >= ENOUGH_PEOPLE;
}

/** One coach's jobs, each in its column. `today` is YYYY-MM-DD. */
export function launchJobsFor(f: LaunchJobFacts, today: string): LaunchJob[] {
  const out: LaunchJob[] = [];
  const columnOf = (id: LaunchJobId) => out.find((j) => j.id === id)?.column;

  for (const spec of LAUNCH_JOBS) {
    const base = { id: spec.id, title: spec.title };

    if (spec.id === "setup") {
      const left = [!f.linkedin_connected ? "Connect LinkedIn" : f.sales_navigator === false && !listsIn(f) ? "Get Sales Navigator" : "", !f.about_done ? "Finish About You" : ""].filter(Boolean);
      out.push(left.length ? { ...base, column: "coach", note: left.join(" · ") } : { ...base, column: "done", note: "Connected, About You done" });
      continue;
    }

    if (spec.id === "go-live") {
      const group = launchGroup({ launching: true, ...f }, today);
      const waits = (f.launch_move === "coach" || f.launch_move === "review") && !launchDue({ launching: true, ...f }, today);
      const needs = [
        !f.linkedin_connected ? "LinkedIn connected" : "",
        columnOf("lists") !== "done" ? "Prospect lists" : "",
        !["coach", "done"].includes(columnOf("connect") ?? "") ? "Connect campaign" : "",
      ].filter(Boolean);
      if (f.connect_live) out.push({ ...base, column: "done", note: "Sending" });
      else if (waits) {
        const label = LAUNCH_GROUPS.find((g) => g.id === group)?.label ?? "With coach";
        out.push({ ...base, column: "coach", note: f.launch_check_on ? `Chase ${shortDay(f.launch_check_on)}` : label });
      } else if (needs.length) out.push({ ...base, column: "todo", blocked: true, note: `Waiting on ${needs.join(", ")}` });
      else out.push({ ...base, column: "todo", note: "Add the people and switch it on" });
      continue;
    }

    const scope = spec.scope!;
    const open = openFor(spec, f.open);
    const real = open.filter((i) => i.kind !== "message");
    const error = f.failed[spec.id] ?? f.failed[scope];
    const working = f.working[spec.id] ?? f.working[scope];
    if (working) {
      out.push({ ...base, column: "working", note: working });
      continue;
    }
    if (open.length) {
      const send = !real.length;
      const blanks = real.reduce((n, i) => n + Object.entries(i.blanks ?? {}).reduce((m, [key, count]) => m + (!spec.sections || spec.sections.includes(key) ? count : 0), 0), 0);
      const missing = `${blanks} blank${blanks === 1 ? "" : "s"} in it`;
      if (spec.id === "connect" && real.some((i) => i.held)) {
        out.push({ ...base, column: "todo", note: "Not ready: no commercial achievement yet", error });
        continue;
      }
      // Campaign messages go out as written: one with a blank isn't ready to read, let alone agree.
      if (blanks && spec.id === "connect") {
        out.push({ ...base, column: "todo", note: `Not ready: ${missing}`, error });
        continue;
      }
      const back = f.back?.[spec.id] === "changed" && send ? undefined : f.back?.[spec.id];
      const waiting = send ? CHECK_NOTE.message : [...new Set(real.map((i) => CHECK_NOTE[i.kind] ?? "To check"))].join(" · ") + (blanks ? ` · ${missing}` : "");
      out.push({ ...base, column: "check", note: back === "changed" ? "Changed as you asked" : back === "answered" ? "Ava answered, nothing changed" : waiting, send, error, back });
      continue;
    }

    // Nothing of Ava's is waiting: where the work itself is.
    if (spec.extra) {
      const column = f.pages[spec.page!];
      // Written isn't asked: an offer nobody has passed on isn't with the coach.
      if (column === "coach_review" && f.released.includes(scope)) out.push({ ...base, column: "coach", note: "They're checking it" });
      else if (error) out.push({ ...base, column: "todo", note: "Try again", error });
      continue;
    }
    if (spec.id === "connect" && f.connect_live) {
      out.push({ ...base, column: "done", note: "Sending" });
      continue;
    }
    if (spec.id === "connect") {
      const written = f.sections[spec.sections![0]];
      if (written === "done") out.push({ ...base, column: "done", note: "Agreed" });
      else if (written === "coach") out.push({ ...base, column: "coach", note: "They're checking it" });
      else {
        const step = f.chain.campaigns;
        out.push({ ...base, column: "todo", blocked: step?.state === "waiting", note: step?.state === "waiting" ? step.note : "Ava can write this", error });
      }
      continue;
    }
    if (spec.id === "lists" && f.chain.lists?.state === "released" && !listsIn(f)) {
      const { note } = f.chain.lists;
      if (note === LISTS_IMPORTING || note === LISTS_FAILED) {
        out.push({ ...base, column: "todo", blocked: note === LISTS_IMPORTING, note, error });
        continue;
      }
      out.push({ ...base, column: "todo", note: `${f.chain.lists.note}, ${f.good_people ? `only ${f.good_people}` : "none"} a good fit`, error });
      continue;
    }
    const states = (spec.id === "ideal-client" ? ["ideal-client", "market"] : [spec.id]).map((id) => f.chain[id]).filter(Boolean);
    const left = states.filter((s) => s.state !== "released");
    if (left.length) {
      const next = left.find((s) => s.state !== "waiting");
      out.push({ ...base, column: "todo", blocked: !next, note: (next ?? left[0]).note, error });
    } else if (spec.id === "linkedin" && f.pages.linkedin !== "done") {
      out.push({ ...base, column: "coach", note: "Waiting for them to copy it to LinkedIn" });
    } else {
      out.push({ ...base, column: "done", note: states[0]?.note && states[0].note !== "Released" ? states[0].note : "Done" });
    }
  }
  return out;
}

/** What a campaign needs to go live, first. Lists and messages are written from the Ideal Client. */
const FIRST_CHECKS = new Set<LaunchJobId>(["ideal-client", "lists", "connect"]);

/**
 * Every job in the order BCA checks them (Zander, 7 Dec): one coach at a time,
 * what gets them live first. Content, Offer and Pitch aren't part of going
 * live, so they come after everyone.
 */
export function inCheckOrder(coaches: LaunchJobCoach[]): { coach: LaunchJobCoach; job: LaunchJob }[] {
  const rank = (job: LaunchJob) => (launchJobSpec(job.id)?.extra ? 2 : FIRST_CHECKS.has(job.id) ? 0 : 1);
  const all = coaches.flatMap((coach) => [...coach.jobs].sort((a, b) => rank(a) - rank(b)).map((job) => ({ coach, job })));
  return [...all.filter((x) => rank(x.job) < 2), ...all.filter((x) => rank(x.job) === 2)];
}

/** The next job waiting for BCA's check after this one, in that order and round again. */
export function nextToCheck(
  coaches: LaunchJobCoach[],
  after: { coachId: string; jobId: string } | null
): { coachId: string; jobId: LaunchJobId } | null {
  const all = inCheckOrder(coaches).map(({ coach, job }) => ({ coachId: coach.coach_id, jobId: job.id, check: job.column === "check" }));
  const at = after ? all.findIndex((x) => x.coachId === after.coachId && x.jobId === after.jobId) : -1;
  const hit = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))].find((x) => x.check);
  return hit ? { coachId: hit.coachId, jobId: hit.jobId } : null;
}

// ---------------------------------------------------------------- into Get Calls

type Step = {
  position: number;
  step_type: string;
  body?: string | null;
  wait_hours?: number | null;
  send_mode?: "auto" | "remind" | null;
  variants?: { key: string; label?: string; body: string }[] | null;
  config?: Record<string, unknown> | null;
};

/**
 * The agreed words put into a campaign that's already set up. With the same
 * number of messages only the words change, so its waits, send settings and
 * Open Profile choices stay. Otherwise the written sequence replaces it.
 */
export function wordsIntoSteps<T extends Step>(current: T[], plan: Step[]): (T | Step)[] {
  const talks = (steps: Step[]) => steps.filter((s) => s.step_type !== "wait");
  const now = talks(current);
  const next = talks(plan);
  const same = now.length === next.length && now.every((s, i) => s.step_type === next[i].step_type);
  if (!same) {
    const invite = current.find((s) => s.step_type === "invite");
    return plan.map((s) => (s.step_type === "invite" && invite?.config ? { ...s, config: { ...invite.config, ...s.config } } : s));
  }
  let i = 0;
  return current.map((step) => {
    if (step.step_type === "wait") return step;
    const words = next[i++];
    return { ...step, body: words.body, ...(step.step_type === "invite" ? { variants: words.variants ?? [] } : {}) };
  });
}

/** Gaps Ava left for a fact we don't have: "[+£profit figure]". They must never go out. */
export function unfilledGaps(text: string): string[] {
  return [...new Set(text.match(/\[[^\]\n]{2,80}\]/g) ?? [])];
}
