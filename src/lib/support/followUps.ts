/**
 * Which Support chats show under Follow up today, just above Needs coach
 * (7 Dec 2026): a job made on the chat that's due, or a coach who hasn't
 * answered for five days. Tasks became jobs on 16 Dec (job 437).
 */

/** A job made on a chat stays pinned there until it's one of these. */
export const FINISHED_JOB_STATUSES = ["done", "live", "parked", "vetoed"] as const;

/** A job made on the chat, with its day, or something Ava thinks BCA promised. */
export type SupportTask = {
  id: string;
  report_id: string;
  body: string;
  /** YYYY-MM-DD */
  due_on: string;
  /** Ava spotted BCA promising this; it isn't a job until BCA presses Add job. */
  suggested?: boolean;
  quote?: string | null;
  saidBy?: string | null;
};

export type SupportFollowUp =
  | { kind: "task"; text: string }
  | { kind: "suggested"; text: string }
  /** `nudge`: worth writing again. False once two chases went unanswered. */
  | { kind: "quiet"; text: string; days: number; nudge: boolean };

export const QUIET_AFTER_DAYS = 5;
/** After this many unanswered chases, writing again isn't working. */
const MAX_CHASES = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A day as YYYY-MM-DD on this computer's calendar, `addDays` from now. */
export function dayKey(addDays = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "Today", "Tomorrow", "2 days late", "14 Dec". */
export function dueLabel(dueOn: string, now = new Date()): string {
  const days = Math.round((Date.parse(dueOn) - Date.parse(dayKey(0, now))) / DAY_MS);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return days === -1 ? "1 day late" : `${-days} days late`;
  return new Date(`${dueOn}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function followUpFor(input: {
  /** This chat's jobs with a day that aren't done, and Ava's suggestions. */
  tasks: SupportTask[];
  /** The inbox shows it as Needs coach. */
  waitingOnCoach: boolean;
  lastActivityAt: string;
  /** When BCA wrote since the coach last did, newest first. */
  bcaSinceCoach: string[];
  now?: Date;
}): SupportFollowUp | null {
  const now = input.now ?? new Date();
  const byDay = [...input.tasks].sort((a, b) => a.due_on.localeCompare(b.due_on));
  const next = byDay.find((t) => !t.suggested);
  if (next && next.due_on <= dayKey(0, now)) return { kind: "task", text: next.body };
  const promised = byDay.find((t) => t.suggested);
  if (promised && promised.due_on <= dayKey(0, now)) return { kind: "suggested", text: `Promised: ${promised.body}` };
  // A job for a later day is the plan: don't chase before it.
  if (next || !input.waitingOnCoach) return null;

  const days = Math.floor((now.getTime() - Date.parse(input.lastActivityAt)) / DAY_MS);
  if (days < QUIET_AFTER_DAYS) return null;
  // Messages days apart are chases; a few in a row are one message.
  const at = input.bcaSinceCoach.map((iso) => Date.parse(iso));
  const chases = at.filter((t, i) => i + 1 < at.length && t - at[i + 1]! >= (QUIET_AFTER_DAYS - 1) * DAY_MS).length;
  const nudge = chases < MAX_CHASES;
  return { kind: "quiet", days, nudge, text: nudge ? `No reply for ${days} days` : "Gone quiet, try calling" };
}
