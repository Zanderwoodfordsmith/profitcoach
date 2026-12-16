import { formatInTimeZone, isValidIanaTimeZone, ymdInTimeZone } from "@/lib/booking/bookingTime";
import { calendarToBookingSettings } from "@/lib/booking/coachCalendars";
import { linkBookingToLead } from "@/lib/booking/leadLink";
import type { CoachCalendarRow } from "@/lib/booking/coachCalendars";
import {
  clampBookingDurationMinutes,
  directBookingWindow,
  directSlotConflicts,
} from "@/lib/booking/directBookingSlot";
import {
  computeBookingSlots,
  slotSearchHorizonDays,
} from "@/lib/booking/computeBookingSlots";
import {
  loadBookingSettingsForCoach,
  loadExistingBookedIntervals,
} from "@/lib/booking/bookingService";
import { createGoogleBookingEvent } from "@/lib/booking/googleCalendar";
import { createUnipileBookingEvent, fetchUnipileBusyIntervals } from "@/lib/booking/unipileCalendar";
import {
  createZoomBookingMeeting,
  deleteZoomBookingMeeting,
} from "@/lib/booking/zoomMeetings";
import { sendBookingConfirmations } from "@/lib/messaging/bookingConfirmations";
import {
  isProgrammeOrientationBooking,
  orientationEventTitle,
  PROGRAMME_ORIENTATION_JOIN_URL,
} from "@/config/programmeOrientationCalendar";
import {
  ADVISORY_BLUEPRINT_CALENDAR_SLUG,
  advisoryBlueprintEventTitle,
} from "@/config/advisoryBlueprintCalendar";
import {
  SUPPORT_CALL_CALENDAR_SLUG,
  supportCallEventTitle,
} from "@/lib/support/supportCallHosts";
import type { ProspectNextCall } from "@/lib/prospectNextCall";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const CLOSED_STATUSES = new Set(["won", "lost", "abandoned"]);

export type CreateCalendarBookingInput = {
  coach: { id: string; displayName: string };
  calendar: CoachCalendarRow;
  contactId: string | null;
  guest: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
  };
  startsAt: string;
  prospectTimezone: string;
  notes?: string | null;
  /** When true, set the contact's prospect_status to booked (unless already closed). */
  markProspectBooked?: boolean;
  /** Coach booking their own calendar — skip public min-notice / advance window. */
  ignorePublicLimits?: boolean;
  /**
   * Staff one-off: this start does not have to be on the public grid or
   * inside weekly hours. Existing bookings and calendar busy time still block it.
   */
  allowUnlistedStart?: boolean;
  /** Used with allowUnlistedStart. Otherwise the calendar's duration applies. */
  durationMinutes?: number;
  /** From a campaign's personal booking link (?lead=), for an exact link back. */
  leadId?: string | null;
  /** The calendar event's title, in place of the one the calendar gives it. */
  eventTitle?: string | null;
};

export type CreateCalendarBookingSuccess = {
  booking: { id: string; starts_at: string; ends_at: string; status: string };
  display: {
    date: string;
    time: string;
    time_end: string;
    time_range: string;
    timezone: string;
    ymd: string;
  };
  whereLabel: string;
  meetingJoinUrl: string | null;
  meetingPhone: string | null;
  meetingInstructions: string | null;
  next_call: ProspectNextCall;
};

export type CreateCalendarBookingResult =
  | { ok: true; data: CreateCalendarBookingSuccess }
  | { ok: false; status: number; error: string };

export async function createCalendarBooking(
  input: CreateCalendarBookingInput
): Promise<CreateCalendarBookingResult> {
  const { coach, calendar, guest } = input;
  const startsAt = input.startsAt.trim();
  const prospectTz = isValidIanaTimeZone(input.prospectTimezone)
    ? input.prospectTimezone
    : "UTC";

  if (!startsAt || Number.isNaN(Date.parse(startsAt))) {
    return { ok: false, status: 400, error: "Invalid starts_at." };
  }
  if (!calendar.is_enabled) {
    return { ok: false, status: 400, error: "This calendar is not enabled." };
  }

  const { settings: coachSettings, rules } = await loadBookingSettingsForCoach(
    coach.id
  );

  let chosen: { startsAt: string; endsAt: string };

  if (input.allowUnlistedStart) {
    const durationMinutes = clampBookingDurationMinutes(
      input.durationMinutes,
      calendar.meeting_duration_minutes
    );
    const slotWindow = directBookingWindow({ startsAt, durationMinutes });
    if (!slotWindow.ok) return slotWindow;

    const bufferMs = Math.max(0, calendar.buffer_minutes) * 60_000;
    const padMs = 36 * 60 * 60 * 1000;
    const rangeStart = new Date(slotWindow.start.getTime() - bufferMs - padMs);
    const rangeEnd = new Date(slotWindow.end.getTime() + bufferMs + padMs);
    const [existing, googleBusy] = await Promise.all([
      loadExistingBookedIntervals(
        coach.id,
        rangeStart.toISOString(),
        rangeEnd.toISOString()
      ),
      fetchUnipileBusyIntervals({
        coachId: coach.id,
        timeMin: rangeStart.toISOString(),
        timeMax: rangeEnd.toISOString(),
      }),
    ]);
    if (
      directSlotConflicts({
        start: slotWindow.start,
        end: slotWindow.end,
        existing: [...existing, ...googleBusy],
        bufferMinutes: calendar.buffer_minutes,
      })
    ) {
      return {
        ok: false,
        status: 409,
        error: "That time overlaps something already on the calendar.",
      };
    }
    chosen = {
      startsAt: slotWindow.start.toISOString(),
      endsAt: slotWindow.end.toISOString(),
    };
  } else {
    if (rules.length === 0) {
      return { ok: false, status: 400, error: "No availability configured." };
    }

    const settings = calendarToBookingSettings(calendar, coachSettings.timezone);
    const windowStart = new Date();
    const windowEnd = new Date(
      windowStart.getTime() +
        slotSearchHorizonDays({
          bookingWindowDays: settings.booking_window_days,
          ignorePublicLimits: input.ignorePublicLimits,
        }) *
          24 *
          60 *
          60 *
          1000
    );

    const [existing, googleBusy] = await Promise.all([
      loadExistingBookedIntervals(
        coach.id,
        windowStart.toISOString(),
        windowEnd.toISOString()
      ),
      fetchUnipileBusyIntervals({
        coachId: coach.id,
        timeMin: windowStart.toISOString(),
        timeMax: windowEnd.toISOString(),
      }),
    ]);

    const slots = computeBookingSlots({
      settings,
      rules,
      existing: [...existing, ...googleBusy],
      ignorePublicLimits: input.ignorePublicLimits,
      daysOff: coachSettings.days_off,
    });
    const match = slots.find(
      (s) => s.startsAt === new Date(startsAt).toISOString()
    );
    const alt = slots.find(
      (s) => new Date(s.startsAt).getTime() === new Date(startsAt).getTime()
    );
    const listed = match ?? alt;
    if (!listed) {
      return { ok: false, status: 409, error: "That time is no longer available." };
    }
    chosen = listed;
  }

  const email = guest.email.trim().toLowerCase();
  const firstName = guest.firstName.trim();
  const lastName = guest.lastName.trim();
  const phone = guest.phone?.trim() || null;
  const guestName = `${firstName} ${lastName}`.trim() || "Guest";

  // Zoom falls back to Google Meet for this booking when the coach's Zoom
  // isn't connected (or Zoom fails), so the person booking is never stopped.
  let locationMode = calendar.location_mode;
  let meetingJoinUrl: string | null = null;
  let meetingPhone: string | null =
    locationMode === "phone" ? calendar.location_phone : null;
  let meetingInstructions: string | null =
    locationMode === "custom" ? calendar.location_custom : null;
  let googleEventId: string | null = null;
  let googleCalendarId: string | null = null;
  let zoomMeetingId: string | null = null;

  if (locationMode === "zoom") {
    const zoom = await createZoomBookingMeeting({
      coachId: coach.id,
      topic: `${calendar.name} with ${guestName}`,
      startsAt: chosen.startsAt,
      endsAt: chosen.endsAt,
    });
    if (zoom) {
      meetingJoinUrl = zoom.joinUrl;
      zoomMeetingId = zoom.meetingId;
    } else {
      console.error(
        "booking: Zoom meeting not created, using Google Meet:",
        coach.id,
        calendar.slug
      );
      locationMode = "google_meet";
    }
  }

  const descriptionParts = [
    locationMode === "zoom" && meetingJoinUrl
      ? `Join: ${meetingJoinUrl}`
      : null,
    locationMode === "custom" && calendar.location_custom
      ? `Join: ${calendar.location_custom.trim()}`
      : null,
    locationMode === "phone" && calendar.location_phone
      ? `Call: ${calendar.location_phone}`
      : null,
    `${calendar.name} with ${coach.displayName}.`,
    `Guest: ${guestName}${email ? ` (${email})` : ""}`,
    phone ? `Phone: ${phone}` : null,
    input.notes?.trim() ? `About:\n${input.notes.trim()}` : null,
  ].filter(Boolean);

  const { data: coachRow } = await supabaseAdmin
    .from("coaches")
    .select("slug")
    .eq("id", coach.id)
    .maybeSingle();
  const coachSlug = String(coachRow?.slug ?? "");
  const orientation = isProgrammeOrientationBooking({
    coachSlug,
    calendarSlug: calendar.slug,
  });

  let eventTitle = calendar.name;
  if (calendar.slug === SUPPORT_CALL_CALENDAR_SLUG) {
    eventTitle = supportCallEventTitle(coachSlug, guestName) ?? calendar.name;
  } else if (calendar.slug === ADVISORY_BLUEPRINT_CALENDAR_SLUG) {
    eventTitle = advisoryBlueprintEventTitle(guestName);
  } else if (orientation) {
    eventTitle = orientationEventTitle(guestName);
    meetingJoinUrl = PROGRAMME_ORIENTATION_JOIN_URL;
    for (let i = descriptionParts.length - 1; i >= 0; i -= 1) {
      const line = String(descriptionParts[i] ?? "");
      if (line.startsWith("Join:") || line.startsWith("Call:")) {
        descriptionParts.splice(i, 1);
      }
    }
    descriptionParts.unshift(`Join: ${PROGRAMME_ORIENTATION_JOIN_URL}`);
  }
  if (input.eventTitle?.trim()) eventTitle = input.eventTitle.trim();

  const eventInput = {
    coachId: coach.id,
    title: eventTitle,
    description: descriptionParts.join("\n"),
    startsAt: chosen.startsAt,
    endsAt: chosen.endsAt,
    guestEmail: email,
    guestName,
    timezone: coachSettings.timezone,
    locationMode: orientation
      ? ("custom" as const)
      : locationMode === "zoom"
        ? ("custom" as const)
        : locationMode,
    locationPhone: calendar.location_phone,
    locationCustom: orientation
      ? PROGRAMME_ORIENTATION_JOIN_URL
      : locationMode === "zoom"
        ? meetingJoinUrl
        : calendar.location_custom,
  };
  const googleEvent =
    (await createUnipileBookingEvent(eventInput)) ??
    (await createGoogleBookingEvent(eventInput));

  if (!googleEvent) {
    console.error(
      "booking calendar event was not created:",
      coach.id,
      calendar.slug,
      email
    );
  }

  if (googleEvent) {
    googleEventId = googleEvent.eventId;
    googleCalendarId = googleEvent.calendarId;
    if (
      googleEvent.hangoutLink &&
      !orientation &&
      locationMode !== "zoom"
    ) {
      meetingJoinUrl = googleEvent.hangoutLink;
    }
  }

  if (orientation) {
    meetingJoinUrl = PROGRAMME_ORIENTATION_JOIN_URL;
  } else if (
    locationMode === "custom" &&
    calendar.location_custom &&
    /^https?:\/\//i.test(calendar.location_custom.trim())
  ) {
    meetingJoinUrl = calendar.location_custom.trim();
  }

  const { data: booking, error } = await supabaseAdmin
    .from("bookings")
    .insert({
      coach_id: coach.id,
      calendar_id: calendar.id,
      contact_id: input.contactId,
      kind: calendar.slug,
      status: "booked",
      starts_at: chosen.startsAt,
      ends_at: chosen.endsAt,
      prospect_timezone: prospectTz,
      prospect_name: guestName,
      prospect_email: email || null,
      prospect_phone: phone,
      notes: input.notes?.trim() || null,
      google_event_id: googleEventId,
      google_calendar_id: googleCalendarId,
      zoom_meeting_id: zoomMeetingId,
      meeting_location_type: orientation ? "custom" : locationMode,
      meeting_join_url: meetingJoinUrl,
      meeting_phone: meetingPhone,
      meeting_instructions: meetingInstructions,
    })
    .select("id, starts_at, ends_at, status")
    .maybeSingle();

  if (error) {
    if (zoomMeetingId) {
      await deleteZoomBookingMeeting({
        coachId: coach.id,
        meetingId: zoomMeetingId,
      });
    }
    if (error.code === "23505") {
      return { ok: false, status: 409, error: "That time is no longer available." };
    }
    console.error("createCalendarBooking:", error);
    return { ok: false, status: 500, error: "Could not create booking." };
  }

  if (booking?.id && input.contactId) {
    // A booked call ends the BOSS Score emails (job 214).
    const { stopScorecardFollowUp } = await import("@/lib/scorecardFollowUp");
    await stopScorecardFollowUp(coach.id, input.contactId);
  }

  if (booking?.id) {
    await linkBookingToLead("bookings", String(booking.id), {
      coachId: coach.id,
      leadId: input.leadId,
      contactId: input.contactId,
      prospectName: guestName,
    });
  }

  let whereLabel = "Details by email";
  if (orientation && meetingJoinUrl) {
    whereLabel = meetingJoinUrl;
  } else if (locationMode === "google_meet") {
    whereLabel = meetingJoinUrl ? "Google Meet" : "Google Meet (invite by email)";
  } else if (locationMode === "zoom") {
    whereLabel = meetingJoinUrl ? "Zoom" : "Zoom (invite by email)";
  } else if (locationMode === "phone" && meetingPhone) {
    whereLabel = `Phone · ${meetingPhone}`;
  } else if (locationMode === "custom" && meetingJoinUrl) {
    whereLabel = "Zoom";
  } else if (locationMode === "custom" && meetingInstructions) {
    whereLabel = meetingInstructions;
  }

  if (booking?.id && email) {
    try {
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
        coach.id
      );
      await sendBookingConfirmations({
        bookingId: booking.id as string,
        coachId: coach.id,
        coachName: coach.displayName,
        coachEmail: authUser.user?.email ?? null,
        contactId: input.contactId,
        calendarId: calendar.id,
        calendarTitle: calendar.name,
        prospectName: guestName,
        prospectEmail: email,
        prospectPhone: phone,
        startsAtIso: chosen.startsAt,
        endsAtIso: chosen.endsAt,
        timezone: prospectTz,
        locationLabel: whereLabel,
        meetingJoinUrl,
        variant: orientation ? "orientation" : undefined,
        calendarEventCreated: Boolean(googleEvent),
      });
    } catch (notifyErr) {
      console.error("booking confirmation notify:", notifyErr);
    }
  }

  if (input.markProspectBooked && input.contactId) {
    const { data: contact } = await supabaseAdmin
      .from("contacts")
      .select("prospect_status")
      .eq("id", input.contactId)
      .maybeSingle();
    const current = String(contact?.prospect_status ?? "").trim().toLowerCase();
    if (!CLOSED_STATUSES.has(current)) {
      await supabaseAdmin
        .from("contacts")
        .update({ prospect_status: "booked" })
        .eq("id", input.contactId)
        .eq("coach_id", coach.id);
    }
  }

  const startDate = new Date(chosen.startsAt);
  const endDate = new Date(chosen.endsAt);
  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  };

  return {
    ok: true,
    data: {
      booking: {
        id: String(booking?.id ?? ""),
        starts_at: chosen.startsAt,
        ends_at: chosen.endsAt,
        status: "booked",
      },
      display: {
        date: formatInTimeZone(startDate, prospectTz, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        time: formatInTimeZone(startDate, prospectTz, timeOpts),
        time_end: formatInTimeZone(endDate, prospectTz, timeOpts),
        time_range: `${formatInTimeZone(startDate, prospectTz, timeOpts)} - ${formatInTimeZone(endDate, prospectTz, timeOpts)}`,
        timezone: prospectTz,
        ymd: ymdInTimeZone(startDate, prospectTz),
      },
      whereLabel,
      meetingJoinUrl,
      meetingPhone,
      meetingInstructions,
      next_call: {
        start_time: chosen.startsAt,
        status_normalized: "booked",
        calendar_name: calendar.name,
        title: calendar.name,
      },
    },
  };
}
