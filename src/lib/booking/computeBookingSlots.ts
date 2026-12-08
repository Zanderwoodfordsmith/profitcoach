import { DEFAULT_DAYS_OFF, isDayOff } from "@/lib/booking/daysOff";
import {
  addDaysYmd,
  minutesToTime,
  parseTimeToMinutes,
  utcToZonedParts,
  ymdInTimeZone,
  zonedLocalToUtc,
} from "@/lib/booking/bookingTime";
import type { MeetingLocationMode } from "@/lib/booking/locationMode";

export type BookingSettingsRow = {
  timezone: string;
  meeting_duration_minutes: number;
  /**
   * Grid for slot start times (e.g. 30 → :00 and :30).
   * Defaults to meeting duration when omitted.
   */
  slot_interval_minutes?: number;
  buffer_minutes: number;
  min_notice_hours: number;
  booking_window_days: number;
  is_enabled: boolean;
  title: string;
  location_mode: MeetingLocationMode;
  location_phone: string | null;
  location_custom: string | null;
  /** Dates with no bookable times ("MM-DD" yearly or "YYYY-MM-DD"). */
  days_off?: string[];
};

export type AvailabilityRuleRow = {
  weekday: number;
  start_time: string; // HH:MM:SS or HH:MM
  end_time: string;
};

export type ExistingBookingInterval = {
  starts_at: string | Date;
  ends_at: string | Date;
};

export type SlotOffer = {
  startsAt: string; // ISO UTC
  endsAt: string;
};

function overlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
  bufferMs: number
): boolean {
  const aS = aStart - bufferMs;
  const aE = aEnd + bufferMs;
  return aS < bEnd && aE > bStart;
}

/** True when [start, end) plus buffer overlaps any existing interval. */
export function intervalsOverlapWithBuffer(
  startMs: number,
  endMs: number,
  existing: ExistingBookingInterval[],
  bufferMinutes: number
): boolean {
  const bufferMs = Math.max(0, bufferMinutes) * 60_000;
  return existing.some((ex) => {
    const s = new Date(ex.starts_at).getTime();
    const e = new Date(ex.ends_at).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e)) return false;
    return overlaps(startMs, endMs, s, e, bufferMs);
  });
}

/** Public booking: calendar days to scan when collecting open days. */
export const PUBLIC_BOOKING_LOOKAHEAD_CAP_DAYS = 90;

/** Coach booking their own calendar: rolling open days, ignoring public window. */
export const COACH_SELF_BOOK_OPEN_DAYS = 90;

/** Calendar-day scan cap for coach self-booking (covers ~90 weekday opens). */
export const COACH_SELF_BOOK_LOOKAHEAD_DAYS = 180;

/**
 * Calendar days to scan when collecting a rolling window of open days
 * (skips weekends / fully booked days).
 */
export function bookingWindowLookaheadDays(
  bookingWindowDays: number,
  maxLookaheadDays = PUBLIC_BOOKING_LOOKAHEAD_CAP_DAYS
): number {
  const n = Math.max(1, Math.floor(bookingWindowDays));
  const cap = Math.max(1, Math.floor(maxLookaheadDays));
  return Math.min(cap, Math.max(n * 4, n + 21));
}

/** Horizon used to fetch existing bookings / busy time around slot search. */
export function slotSearchHorizonDays(input: {
  bookingWindowDays: number;
  ignorePublicLimits?: boolean;
}): number {
  if (input.ignorePublicLimits) {
    return bookingWindowLookaheadDays(
      COACH_SELF_BOOK_OPEN_DAYS,
      COACH_SELF_BOOK_LOOKAHEAD_DAYS
    );
  }
  return bookingWindowLookaheadDays(input.bookingWindowDays);
}

/**
 * Compute bookable slots in UTC for a coach window.
 * Availability rule times are wall-clock in coach timezone.
 *
 * `booking_window_days` is a rolling count of days that still have at least
 * one open slot (not a raw calendar span from today). Late Friday with a
 * 3-day window and Mon–Fri rules → Mon/Tue/Wed, not Fri/Sat/Sun.
 *
 * `ignorePublicLimits` drops min-notice and the public advance window so a
 * coach can book their own calendar. Weekly hours and conflicts still apply.
 */
export function computeBookingSlots(input: {
  settings: BookingSettingsRow;
  rules: AvailabilityRuleRow[];
  existing: ExistingBookingInterval[];
  /** Prospect/viewer timezone — only used to bound "today"; slots are absolute. */
  now?: Date;
  ignorePublicLimits?: boolean;
  /** Coach-wide days off; no slots on these dates. */
  daysOff?: string[] | null;
}): SlotOffer[] {
  const now = input.now ?? new Date();
  const coachTz = input.settings.timezone;
  const durationMin = input.settings.meeting_duration_minutes;
  const intervalMin = Math.max(
    5,
    Math.floor(input.settings.slot_interval_minutes ?? durationMin)
  );
  const bufferMs = input.settings.buffer_minutes * 60_000;
  const minNoticeMs = input.ignorePublicLimits
    ? 0
    : input.settings.min_notice_hours * 3_600_000;
  const earliestMs = now.getTime() + minNoticeMs;

  const openDaysTarget = input.ignorePublicLimits
    ? COACH_SELF_BOOK_OPEN_DAYS
    : Math.max(1, Math.floor(input.settings.booking_window_days));
  const coachToday = ymdInTimeZone(now, coachTz);
  const scanEndYmd = addDaysYmd(
    coachToday,
    slotSearchHorizonDays({
      bookingWindowDays: input.settings.booking_window_days,
      ignorePublicLimits: input.ignorePublicLimits,
    }) - 1
  );

  const existingMs = input.existing.map((b) => {
    const s = new Date(b.starts_at).getTime();
    const e = new Date(b.ends_at).getTime();
    return { s, e };
  });

  const rulesByWeekday = new Map<number, AvailabilityRuleRow[]>();
  for (const rule of input.rules) {
    const list = rulesByWeekday.get(rule.weekday) ?? [];
    list.push(rule);
    rulesByWeekday.set(rule.weekday, list);
  }

  const slots: SlotOffer[] = [];
  let cursorYmd = coachToday;
  let openDaysFound = 0;

  while (cursorYmd <= scanEndYmd && openDaysFound < openDaysTarget) {
    if (isDayOff(cursorYmd, input.daysOff)) {
      cursorYmd = addDaysYmd(cursorYmd, 1);
      continue;
    }
    const [y, m, d] = cursorYmd.split("-").map(Number);
    // Noon UTC probe to read weekday in coach TZ for this calendar date
    const probe = zonedLocalToUtc({
      year: y,
      month: m,
      day: d,
      hour: 12,
      minute: 0,
      timeZone: coachTz,
    });
    const weekday = utcToZonedParts(probe, coachTz).weekday;
    const dayRules = rulesByWeekday.get(weekday) ?? [];

    const daySlots: SlotOffer[] = [];
    for (const rule of dayRules) {
      const startMin = parseTimeToMinutes(rule.start_time.slice(0, 5));
      const endMin = parseTimeToMinutes(rule.end_time.slice(0, 5));
      // Snap first start to the interval grid (e.g. :00 / :30), at or after window open.
      let slotStart =
        Math.ceil(startMin / intervalMin) * intervalMin;
      if (slotStart < startMin) slotStart += intervalMin;
      for (; slotStart + durationMin <= endMin; slotStart += intervalMin) {
        const { hour, minute } = minutesToTime(slotStart);
        const starts = zonedLocalToUtc({
          year: y,
          month: m,
          day: d,
          hour,
          minute,
          timeZone: coachTz,
        });
        const ends = new Date(starts.getTime() + durationMin * 60_000);
        if (starts.getTime() < earliestMs) continue;

        const taken = existingMs.some((ex) =>
          overlaps(starts.getTime(), ends.getTime(), ex.s, ex.e, bufferMs)
        );
        if (taken) continue;

        daySlots.push({
          startsAt: starts.toISOString(),
          endsAt: ends.toISOString(),
        });
      }
    }

    if (daySlots.length > 0) {
      slots.push(...daySlots);
      openDaysFound += 1;
    }

    cursorYmd = addDaysYmd(cursorYmd, 1);
  }

  return slots;
}

/** Mon–Fri 09:00–17:00 defaults when enabling booking with no rules. */
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** What's wrong with these weekly hours, in plain words, or null when they can be saved. */
export function availabilityRulesError(rules: AvailabilityRuleRow[]): string | null {
  if (!Array.isArray(rules)) return "Invalid weekly hours.";
  const time = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
  for (const rule of rules) {
    const day = WEEKDAY_NAMES[rule?.weekday];
    if (!day) return "Invalid weekly hours.";
    if (!time.test(rule.start_time ?? "") || !time.test(rule.end_time ?? "")) {
      return `${day} needs a start and an end time. Nothing was saved.`;
    }
    const start = rule.start_time.slice(0, 5);
    const end = rule.end_time.slice(0, 5);
    if (start >= end) {
      return `${day} ends (${end}) before it starts (${start}). Check am and pm: 2 pm is 14:00. Nothing was saved.`;
    }
  }
  return null;
}

export const DEFAULT_WEEKDAY_AVAILABILITY: AvailabilityRuleRow[] = [
  { weekday: 1, start_time: "09:00", end_time: "17:00" },
  { weekday: 2, start_time: "09:00", end_time: "17:00" },
  { weekday: 3, start_time: "09:00", end_time: "17:00" },
  { weekday: 4, start_time: "09:00", end_time: "17:00" },
  { weekday: 5, start_time: "09:00", end_time: "17:00" },
];

export const DEFAULT_BOOKING_SETTINGS: Omit<
  BookingSettingsRow,
  "is_enabled"
> & { is_enabled: boolean } = {
  timezone: "Europe/London",
  meeting_duration_minutes: 15,
  buffer_minutes: 0,
  min_notice_hours: 24,
  booking_window_days: 14,
  is_enabled: true,
  title: "15-Minute Discovery Call",
  location_mode: "google_meet",
  location_phone: null,
  location_custom: null,
  days_off: [...DEFAULT_DAYS_OFF],
};
