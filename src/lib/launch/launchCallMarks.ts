import { LAUNCH_DAYS, type LaunchCallId } from "@/lib/activation/launchPlan";

/**
 * Who's had which of the three launch calls (9 Dec): the Calls columns on
 * Admin → Coaches → Launch. BCA marks each one by hand (coach_launch_calls).
 * Safe for the browser.
 */

export type LaunchCallState = "held" | "partly" | "booked";
export type LaunchCallMark = { state: LaunchCallState; on: string | null; link: string | null; note: string | null };
export type LaunchCallMarks = Partial<Record<LaunchCallId, LaunchCallMark>>;

export const LAUNCH_CALLS: { id: LaunchCallId; label: string }[] = [
  { id: "kickoff", label: "Kick-off" },
  { id: "launch", label: "Launch" },
  { id: "check-in", label: "Check-in" },
];

export const CALL_STATE_LABEL: Record<LaunchCallState, string> = { held: "Held", partly: "Partly held", booked: "Booked" };

export function isLaunchCallId(v: unknown): v is LaunchCallId {
  return LAUNCH_CALLS.some((c) => c.id === v);
}

export function isCallState(v: unknown): v is LaunchCallState {
  return v === "held" || v === "partly" || v === "booked";
}

const dayOf = (id: LaunchCallId) => LAUNCH_DAYS.find((d) => d.call === id)?.day ?? 0;

/** Each call counts from the one before, as on the Timeline: Launch 14 days after Kick-off, Check-in 30 after Launch. */
export const CALL_AFTER: Partial<Record<LaunchCallId, { after: LaunchCallId; days: number }>> = {
  launch: { after: "kickoff", days: dayOf("launch") - dayOf("kickoff") },
  "check-in": { after: "launch", days: dayOf("check-in") - dayOf("launch") },
};

/** The day this call is due (YYYY-MM-DD): so many days after the one before was held. Null until that one has a day. */
export function callDue(id: LaunchCallId, marks: LaunchCallMarks): string | null {
  const rule = CALL_AFTER[id];
  const before = rule ? marks[rule.after] : undefined;
  if (!rule || !before?.on || before.state === "booked") return null;
  const d = new Date(`${before.on}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + rule.days);
  return d.toISOString().slice(0, 10);
}

/** "21 Oct", or "21 Oct 2025" when it isn't this year. */
export function shortDay(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const sameYear = d.getUTCFullYear() === new Date().getUTCFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}
