import { LAUNCH_DAYS, type LaunchCallId } from "@/lib/activation/launchPlan";
import { LAUNCH_CALLS } from "@/lib/launch/launchCallMarks";

/**
 * What a call booked from Support → Calendar is (job 434): a support call, or
 * one of the three launch calls. Safe for the browser.
 */
export type SupportCallKind = "support" | LaunchCallId;

export const SUPPORT_CALL_KINDS: {
  id: SupportCallKind;
  label: string;
  /** Null: the host's support calendar length. */
  minutes: number | null;
}[] = [
  { id: "support", label: "Support", minutes: null },
  ...LAUNCH_CALLS.map((call) => ({
    id: call.id,
    label: call.label,
    minutes: LAUNCH_DAYS.find((day) => day.call === call.id)?.minutes ?? null,
  })),
];

export function isSupportCallKind(value: unknown): value is SupportCallKind {
  return SUPPORT_CALL_KINDS.some((kind) => kind.id === value);
}

/** One event on Support → Calendar. */
export type SupportCalendarEvent = {
  id: string;
  starts_at: string;
  ends_at: string;
  /** "Busy" on someone else's calendar, unless it's a BCA call. */
  title: string;
  all_day: boolean;
  /** A BCA call ("BCA Support Call : …"). */
  bca: boolean;
};
