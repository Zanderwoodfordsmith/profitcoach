import { NextResponse } from "next/server";
import {
  createCoachCalendar,
  ensureDefaultCoachCalendars,
  listCoachCalendars,
  loadBookingSettingsForCoach,
  loadCoachTimezone,
  upsertBookingSettings,
} from "@/lib/booking/bookingService";
import {
  availabilityRulesError,
  type AvailabilityRuleRow,
} from "@/lib/booking/computeBookingSlots";
import { isValidIanaTimeZone } from "@/lib/booking/bookingTime";
import {
  requireCoachOrAdmin,
  resolveCoachTarget,
} from "@/lib/booking/resolveCoachTarget";
import { loadZoomConnectionStatus } from "@/lib/booking/zoomMeetings";

export async function GET(request: Request) {
  const auth = await requireCoachOrAdmin(request);
  if (auth.error || !auth.userId || !auth.role) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const url = new URL(request.url);
  const forSlug = url.searchParams.get("forSlug");

  let target: Awaited<ReturnType<typeof resolveCoachTarget>>;
  try {
    target = await resolveCoachTarget({
      auth: { userId: auth.userId, role: auth.role },
      forSlug,
      impersonateCoachId: auth.impersonateCoachId,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not set up coach profile." },
      { status: 500 }
    );
  }

  if (!target.ok) {
    return NextResponse.json({ error: target.error }, { status: target.status });
  }

  const calendars = await ensureDefaultCoachCalendars(target.coach.id);
  const timezone = await loadCoachTimezone(target.coach.id);
  const { settings, rules } = await loadBookingSettingsForCoach(target.coach.id);
  const zoom = await loadZoomConnectionStatus(target.coach.id);

  return NextResponse.json({
    slug: target.coach.slug,
    timezone,
    rules,
    days_off: settings.days_off,
    calendars,
    is_self: target.isSelf,
    zoom_connected: zoom.connected,
  });
}

type CreateBody = {
  name?: string;
  meeting_duration_minutes?: number;
  forSlug?: string;
};

/** Create a booking calendar for the coach. */
export async function POST(request: Request) {
  const auth = await requireCoachOrAdmin(request);
  if (auth.error || !auth.userId || !auth.role) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let body: CreateBody;
  try {
    body = (await request.json()) as CreateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  let target: Awaited<ReturnType<typeof resolveCoachTarget>>;
  try {
    target = await resolveCoachTarget({
      auth: { userId: auth.userId, role: auth.role },
      forSlug: body.forSlug,
      impersonateCoachId: auth.impersonateCoachId,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not set up coach profile." },
      { status: 500 }
    );
  }

  if (!target.ok) {
    return NextResponse.json({ error: target.error }, { status: target.status });
  }

  try {
    const calendar = await createCoachCalendar(target.coach.id, {
      name: body.name ?? "",
      meeting_duration_minutes: body.meeting_duration_minutes,
    });
    return NextResponse.json({ calendar });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not create.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

type PatchBody = {
  timezone?: string;
  rules?: AvailabilityRuleRow[];
  days_off?: string[];
  forSlug?: string;
};

/** Patch shared coach-level timezone / weekly availability. */
export async function PATCH(request: Request) {
  const auth = await requireCoachOrAdmin(request);
  if (auth.error || !auth.userId || !auth.role) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let body: PatchBody;
  try {
    body = (await request.json()) as PatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  let target: Awaited<ReturnType<typeof resolveCoachTarget>>;
  try {
    target = await resolveCoachTarget({
      auth: { userId: auth.userId, role: auth.role },
      forSlug: body.forSlug,
      impersonateCoachId: auth.impersonateCoachId,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not set up coach profile." },
      { status: 500 }
    );
  }

  if (!target.ok) {
    return NextResponse.json({ error: target.error }, { status: target.status });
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
  if (body.rules !== undefined) patch.rules = body.rules;
  if (body.days_off !== undefined) patch.days_off = body.days_off;

  if (Object.keys(patch).length > 0) {
    try {
      await upsertBookingSettings(target.coach.id, patch);
    } catch (e) {
      console.error("Saving booking settings failed:", e);
      return NextResponse.json(
        { error: "Could not save. Please try again." },
        { status: 500 }
      );
    }
  }

  const calendars = await listCoachCalendars(target.coach.id);
  const timezone = await loadCoachTimezone(target.coach.id);
  const { settings, rules } = await loadBookingSettingsForCoach(target.coach.id);

  return NextResponse.json({
    slug: target.coach.slug,
    timezone,
    rules,
    days_off: settings.days_off,
    calendars,
    is_self: target.isSelf,
  });
}
