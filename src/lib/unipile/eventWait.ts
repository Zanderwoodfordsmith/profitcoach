import {
  DEFAULT_CAMPAIGN_TZ,
  fromDateTimeLocal,
  toDateTimeLocal,
} from "@/lib/campaigns/scheduledStart";
import {
  campaignStepCreatesJob,
  waitEventSide,
} from "@/lib/unipile/campaignStepTypes";
import { clampWaitHours, formatWaitDuration } from "@/lib/unipile/waitDuration";

/**
 * Waits timed from the campaign's own date (a webinar), rather than on from
 * the last send: "2 weeks before", "1 hour before", "1 day after". The rules:
 *
 * - Someone who gets to a reminder after its time skips it, and waits for the
 *   next one. "1 week to go" never goes out with three days left. A follow-up
 *   for after the event can still go up to a day late.
 * - One held up by sending limits can still go until the next one's time. A
 *   reminder also stops when the event starts. After that it is skipped.
 * - Nobody is ever moved back to a step they are past.
 */

export type CampaignEvent = { at: Date; timeZone: string };

export type TimedStep = {
  id?: string;
  position: number;
  step_type: string;
  wait_hours?: number | string | null;
  config?: unknown;
};

/** The send run is every 5 minutes, so a reminder this late still counts as on time. */
const ON_TIME_MS = 15 * 60_000;
const HOUR_MS = 3600_000;
/** "Thanks for coming" is still worth sending the next morning. */
const FOLLOW_UP_LATE_MS = 24 * HOUR_MS;

export function campaignEventFrom(row: {
  event_at?: unknown;
  timezone?: unknown;
} | null | undefined): CampaignEvent | null {
  const at = typeof row?.event_at === "string" ? new Date(row.event_at) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const zone = typeof row?.timezone === "string" ? row.timezone.trim() : "";
  return { at, timeZone: zone || DEFAULT_CAMPAIGN_TZ };
}

export function isEventWait(step: TimedStep): boolean {
  return step.step_type === "wait" && waitEventSide(step.config) != null;
}

export function hasEventWait(steps: TimedStep[]): boolean {
  return steps.some(isEventWait);
}

/** "Wait 2 days", "2 weeks before the date" or "1 day after the date". */
export function waitLabel(step: Pick<TimedStep, "wait_hours" | "config">): string {
  const length = formatWaitDuration(Number(step.wait_hours ?? 24));
  const side = waitEventSide(step.config);
  return side ? `${length} ${side} the date` : `Wait ${length}`;
}

function waitHours(step: TimedStep): number {
  return clampWaitHours(Number(step.wait_hours ?? 24));
}

/** Hours from the date to a dated wait's time: minus before it, plus after it. */
function hoursFromEvent(wait: Pick<TimedStep, "wait_hours" | "config">): number {
  const hours = clampWaitHours(Number(wait.wait_hours ?? 24));
  return waitEventSide(wait.config) === "before" ? -hours : hours;
}

/** When a dated wait is up. Whole days keep the event's clock time across a clock change. */
export function eventWaitTime(
  event: CampaignEvent,
  wait: Pick<TimedStep, "wait_hours" | "config">
): Date {
  const hours = hoursFromEvent(wait);
  if (hours % 24 !== 0) return new Date(event.at.getTime() + hours * HOUR_MS);
  const [day, time] = toDateTimeLocal(event.at, event.timeZone).split("T");
  const [y, m, d] = day!.split("-").map(Number);
  const moved = new Date(Date.UTC(y!, m! - 1, d! + hours / 24));
  return fromDateTimeLocal(`${moved.toISOString().slice(0, 10)}T${time}`, event.timeZone);
}

/**
 * The dated wait a step counts from, and the ordinary waits since it.
 * A connection request starts afresh: what follows depends on when they accept.
 */
function countsFrom(
  steps: TimedStep[],
  position: number
): { wait: TimedStep; hoursSince: number } | null {
  let hoursSince = 0;
  for (const step of steps
    .filter((s) => s.position < position)
    .sort((a, b) => b.position - a.position)) {
    if (step.step_type === "invite") return null;
    if (step.step_type !== "wait") continue;
    if (isEventWait(step)) return { wait: step, hoursSince };
    hoursSince += waitHours(step);
  }
  return null;
}

function isInvite(steps: TimedStep[], position: number): boolean {
  return steps.find((s) => s.position === position)?.step_type === "invite";
}

/** Nothing but a dated wait holds this step. */
export function isHeldByDate(steps: TimedStep[], position: number): boolean {
  return countsFrom(steps, position)?.hoursSince === 0;
}

/** Sent at a set time before or after the date. A connection request held by the date is not: it can go late. */
export function isReminderStep(steps: TimedStep[], position: number): boolean {
  return isHeldByDate(steps, position) && !isInvite(steps, position);
}

/** A follow-up to a reminder: "Wait 1 day" after the last one, say. */
export function isAfterReminder(steps: TimedStep[], position: number): boolean {
  return (countsFrom(steps, position)?.hoursSince ?? 0) > 0;
}

/** When a step is due against the date. Null when it doesn't count from it. */
export function dueAgainstEvent(
  steps: TimedStep[],
  position: number,
  event: CampaignEvent
): Date | null {
  const from = countsFrom(steps, position);
  if (!from) return null;
  return new Date(
    eventWaitTime(event, from.wait).getTime() + from.hoursSince * HOUR_MS
  );
}

/** Too late to send from here on. Null when it can go at any time. */
export function reminderDeadline(
  steps: TimedStep[],
  position: number,
  event: CampaignEvent
): Date | null {
  const due = dueAgainstEvent(steps, position, event);
  if (!due || isInvite(steps, position)) return null;
  // A reminder is no use once it has started. A follow-up ("thanks for coming") is.
  const start = due < event.at ? event.at : null;
  for (const step of steps
    .filter((s) => s.position > position)
    .sort((a, b) => a.position - b.position)) {
    if (step.step_type === "invite") break;
    if (!isEventWait(step)) continue;
    const next = eventWaitTime(event, step);
    if (next > due) return start && start < next ? start : next;
  }
  return start;
}

/** Due within the last hour. */
export function isOnTime(due: Date, now: Date): boolean {
  return now.getTime() - due.getTime() < HOUR_MS;
}

/**
 * Goes even outside the coach's sending hours: it is on time, or about to be
 * too late. One held up for longer waits for the morning.
 */
export function sendsAtAnyHourNow(due: Date, deadline: Date | null, now: Date): boolean {
  return isOnTime(due, now) || (deadline != null && deadline.getTime() - now.getTime() < 2 * HOUR_MS);
}

/** The date has passed and so has everything timed for after it. */
export function eventIsOver(steps: TimedStep[], event: CampaignEvent, now: Date): boolean {
  if (event.at > now) return false;
  return !steps.some((step) => {
    if (step.step_type === "wait") return false;
    const due = dueAgainstEvent(steps, step.position, event);
    return due != null && due >= event.at && now.getTime() - due.getTime() < FOLLOW_UP_LATE_MS;
  });
}

/** The first dated wait that falls before the step above it, so can't go at its time. */
export function eventWaitOutOfOrder(steps: TimedStep[]): TimedStep | null {
  let last: number | null = null;
  for (const step of [...steps].sort((a, b) => a.position - b.position)) {
    if (step.step_type === "invite") last = null;
    if (step.step_type !== "wait") continue;
    if (isEventWait(step)) {
      const at = hoursFromEvent(step);
      if (last != null && at < last) return step;
      last = at;
    } else if (last != null) {
      last += waitHours(step);
    }
  }
  return null;
}

export type NextSend = {
  position: number;
  /** Null while a dated wait has no date to count from. */
  at: Date | null;
  completed: boolean;
  /** Steps gone past on the way: ones that don't send, and reminders missed. */
  passed: Array<{ step: TimedStep; at: Date; missed: boolean }>;
};

/** From `position`, the next step that sends and when. Works out times only, changes nothing. */
export function nextSendFrom(input: {
  steps: TimedStep[];
  position: number;
  event: CampaignEvent | null;
  now: Date;
  /** They are already waiting at this step: count from when it is due, not from now. */
  alreadyWaiting?: boolean;
}): NextSend {
  const { steps, event, now } = input;
  const passed: NextSend["passed"] = [];
  let position = input.position;
  let at = now;
  let onEventTime = false;

  if (input.alreadyWaiting && countsFrom(steps, position)) {
    if (!event) return { position, at: null, completed: false, passed };
    at = dueAgainstEvent(steps, position, event)!;
    onEventTime = true;
  }

  for (;;) {
    const step = steps.find((s) => s.position === position);
    if (!step) return { position, at, completed: true, passed };
    if (step.step_type === "wait") {
      if (isEventWait(step)) {
        if (!event) return { position, at: null, completed: false, passed };
        at = eventWaitTime(event, step);
        onEventTime = true;
      } else {
        at = new Date(at.getTime() + waitHours(step) * HOUR_MS);
      }
      position += 1;
      continue;
    }
    // Connection requests carry no "one week to go", so they are never missed.
    if (step.step_type === "invite") onEventTime = false;
    const deadline = onEventTime && event ? reminderDeadline(steps, position, event) : null;
    const lateOk = event && at >= event.at ? FOLLOW_UP_LATE_MS : ON_TIME_MS;
    const missed =
      onEventTime &&
      (at.getTime() < now.getTime() - lateOk ||
        (deadline != null && deadline.getTime() <= now.getTime()));
    if (!missed && campaignStepCreatesJob(step.step_type, step.config)) {
      return { position, at: at < now ? now : at, completed: false, passed };
    }
    passed.push({ step, at, missed });
    position += 1;
  }
}
