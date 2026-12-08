import { NextResponse } from "next/server";
import { isValidIanaTimeZone } from "@/lib/booking/bookingTime";
import {
  ensureCoachRowForUser,
  loadBookingSettingsForCoach,
  upsertBookingSettings,
} from "@/lib/booking/bookingService";
import {
  availabilityRulesError,
  type AvailabilityRuleRow,
} from "@/lib/booking/computeBookingSlots";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import {
  isMeetingLocationMode,
  type MeetingLocationMode,
} from "@/lib/booking/locationMode";

/**
 * Booking settings for the effective coach (honors view-as impersonation).
 */
export async function GET(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let coach: { id: string; slug: string };
  try {
    coach = await ensureCoachRowForUser(auth.userId);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Could not set up coach profile for booking." },
      { status: 500 }
    );
  }

  const { settings, rules } = await loadBookingSettingsForCoach(coach.id);

  return NextResponse.json({
    slug: coach.slug,
    settings,
    rules,
  });
}

type PatchBody = {
  timezone?: string;
  meeting_duration_minutes?: number;
  buffer_minutes?: number;
  min_notice_hours?: number;
  booking_window_days?: number;
  is_enabled?: boolean;
  title?: string;
  location_mode?: MeetingLocationMode;
  location_phone?: string | null;
  location_custom?: string | null;
  rules?: AvailabilityRuleRow[];
};

export async function PATCH(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let coach: { id: string; slug: string };
  try {
    coach = await ensureCoachRowForUser(auth.userId);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Could not set up coach profile for booking." },
      { status: 500 }
    );
  }

  let body: PatchBody;
  try {
    body = (await request.json()) as PatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (body.timezone !== undefined && !isValidIanaTimeZone(body.timezone)) {
    return NextResponse.json({ error: "Invalid timezone." }, { status: 400 });
  }

  if (body.rules !== undefined) {
    const rulesError = availabilityRulesError(body.rules);
    if (rulesError) {
      return NextResponse.json({ error: rulesError }, { status: 400 });
    }
  }

  const patch: Parameters<typeof upsertBookingSettings>[1] = {};
  if (body.timezone !== undefined) patch.timezone = body.timezone;
  if (body.meeting_duration_minutes !== undefined) {
    patch.meeting_duration_minutes = body.meeting_duration_minutes;
  }
  if (body.buffer_minutes !== undefined) patch.buffer_minutes = body.buffer_minutes;
  if (body.min_notice_hours !== undefined) {
    patch.min_notice_hours = body.min_notice_hours;
  }
  if (body.booking_window_days !== undefined) {
    patch.booking_window_days = body.booking_window_days;
  }
  if (body.is_enabled !== undefined) patch.is_enabled = body.is_enabled;
  if (body.title !== undefined) {
    patch.title = body.title.trim() || "15-Minute Discovery Call";
  }
  if (body.location_mode !== undefined) {
    if (!isMeetingLocationMode(body.location_mode)) {
      return NextResponse.json(
        { error: "Invalid location_mode." },
        { status: 400 }
      );
    }
    patch.location_mode = body.location_mode;
  }
  if (body.location_phone !== undefined) {
    patch.location_phone = body.location_phone?.trim() || null;
  }
  if (body.location_custom !== undefined) {
    patch.location_custom = body.location_custom?.trim() || null;
  }
  if (body.rules !== undefined) patch.rules = body.rules;

  let result: Awaited<ReturnType<typeof upsertBookingSettings>>;
  try {
    result = await upsertBookingSettings(coach.id, patch);
  } catch (e) {
    console.error("Saving booking settings failed:", e);
    return NextResponse.json(
      { error: "Could not save. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    slug: coach.slug,
    settings: result.settings,
    rules: result.rules,
  });
}
