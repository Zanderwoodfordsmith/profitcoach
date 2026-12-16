import { NextResponse } from "next/server";
import {
  findOrCreateProspectContact,
  loadCoachBySlug,
  loadCoachCalendarBySlug,
  loadCoachTimezone,
} from "@/lib/booking/bookingService";
import { createCalendarBooking } from "@/lib/booking/createCalendarBooking";
import { clampBookingDurationMinutes } from "@/lib/booking/directBookingSlot";
import { loadUnipileBusyForRange } from "@/lib/booking/unipileCalendar";
import { requireAdmin } from "@/lib/requireAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  isSupportCallKind,
  SUPPORT_CALL_KINDS,
  type SupportCalendarEvent,
} from "@/lib/support/supportCallKinds";
import {
  isSupportCallHostSlug,
  SUPPORT_CALL_CALENDAR_SLUG,
  supportCallEventTitle,
  supportCallHostDisplayName,
} from "@/lib/support/supportCallHosts";
import { loadSupportCallContactPrefill } from "@/lib/support/supportCallPrefill";

export const runtime = "nodejs";

/**
 * Support → Calendar (job 434): Zander's or Pam's week, and booking a coach's
 * call into it. Same invite, confirmation and reminders as a ticket booking.
 */

const MAX_RANGE_MS = 8 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 400;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseBound(raw: string | null): Date | null {
  const value = raw?.trim();
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const url = new URL(request.url);
  const hostSlug = url.searchParams.get("host")?.trim().toLowerCase() ?? "";
  if (!isSupportCallHostSlug(hostSlug)) {
    return NextResponse.json({ error: "Unknown support host." }, { status: 400 });
  }
  const from = parseBound(url.searchParams.get("from"));
  const to = parseBound(url.searchParams.get("to"));
  if (!from || !to || to <= from || to.getTime() - from.getTime() > MAX_RANGE_MS) {
    return NextResponse.json({ error: "Pick one week." }, { status: 400 });
  }

  const host = await loadCoachBySlug(hostSlug);
  if (!host) {
    return NextResponse.json({ error: "Host not found." }, { status: 404 });
  }

  const [calendar, busy] = await Promise.all([
    loadCoachCalendarBySlug(host.id, SUPPORT_CALL_CALENDAR_SLUG),
    loadUnipileBusyForRange({
      coachId: host.id,
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
    }),
  ]);

  // Your own calendar shows what each event is; someone else's shows Busy.
  const own = host.id === auth.userId;
  const events: SupportCalendarEvent[] = busy.intervals
    .slice(0, MAX_EVENTS)
    .map((row, index) => {
      const title = row.title?.trim() || "Busy";
      const bca = /^BCA /.test(title);
      return {
        id: row.id || `${row.starts_at}:${row.ends_at}:${index}`,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        title: own || bca ? title : "Busy",
        all_day: Boolean(row.all_day),
        bca,
      };
    });

  return NextResponse.json({
    default_minutes: calendar?.meeting_duration_minutes ?? 20,
    connected: busy.connected,
    error: busy.calendar_error,
    events,
  });
}

type BookBody = {
  host_slug?: string;
  coach_id?: string;
  kind?: string;
  starts_at?: string;
  duration_minutes?: number;
};

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  let body: BookBody;
  try {
    body = (await request.json()) as BookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const hostSlug = body.host_slug?.trim().toLowerCase() ?? "";
  if (!isSupportCallHostSlug(hostSlug)) {
    return NextResponse.json({ error: "Unknown support host." }, { status: 400 });
  }
  const kind = isSupportCallKind(body.kind) ? body.kind : "support";
  const kindDef = SUPPORT_CALL_KINDS.find((k) => k.id === kind)!;
  const coachId = body.coach_id?.trim() ?? "";
  if (!coachId) {
    return NextResponse.json({ error: "Pick a coach." }, { status: 400 });
  }
  const startsAt = body.starts_at?.trim() ?? "";
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) {
    return NextResponse.json({ error: "Pick a time." }, { status: 400 });
  }

  const contact = await loadSupportCallContactPrefill(coachId);
  const email = contact.email?.trim().toLowerCase() ?? "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "This coach has no email address, so the invite can't be sent." },
      { status: 400 }
    );
  }
  const firstName = contact.firstName?.trim() || "Guest";
  const lastName = contact.lastName?.trim() || "";

  const host = await loadCoachBySlug(hostSlug);
  if (!host) {
    return NextResponse.json({ error: "Host not found." }, { status: 404 });
  }
  const calendar = await loadCoachCalendarBySlug(host.id, SUPPORT_CALL_CALENDAR_SLUG);
  if (!calendar) {
    return NextResponse.json({ error: "Support calendar not found." }, { status: 404 });
  }

  const durationMinutes = clampBookingDurationMinutes(
    body.duration_minutes,
    kindDef.minutes ?? calendar.meeting_duration_minutes
  );
  // A launch call goes out as "Kick-off call" in the invite, emails and reminders.
  const launchCall = kind === "support" ? null : kind;
  const timezone = await loadCoachTimezone(host.id);
  const contactId = await findOrCreateProspectContact({
    coachId: host.id,
    email,
    firstName,
    lastName,
    phone: contact.phone,
  });

  const result = await createCalendarBooking({
    coach: { id: host.id, displayName: host.displayName },
    calendar: launchCall ? { ...calendar, name: `${kindDef.label} call` } : calendar,
    contactId,
    guest: { firstName, lastName, email, phone: contact.phone?.trim() || null },
    startsAt,
    prospectTimezone: timezone,
    allowUnlistedStart: true,
    durationMinutes,
    ignorePublicLimits: true,
    eventTitle: launchCall
      ? supportCallEventTitle(hostSlug, `${firstName} ${lastName}`, `${kindDef.label} Call`)
      : null,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  // Show it as Booked on Admin → Coaches → Launch, unless that call is already marked held.
  if (launchCall) {
    const { data: mark } = await supabaseAdmin
      .from("coach_launch_calls")
      .select("state")
      .eq("coach_id", coachId)
      .eq("call", launchCall)
      .maybeSingle();
    if (!mark || mark.state === "booked") {
      const { error } = await supabaseAdmin.from("coach_launch_calls").upsert(
        {
          coach_id: coachId,
          call: launchCall,
          state: "booked",
          held_on: result.data.display.ymd,
          updated_at: new Date().toISOString(),
          updated_by: auth.userId,
        },
        { onConflict: "coach_id,call" }
      );
      if (error) console.error("support calendar launch mark:", error.message);
    }
  }

  return NextResponse.json({
    id: result.data.booking.id,
    starts_at: result.data.booking.starts_at,
    ends_at: result.data.booking.ends_at,
    display: result.data.display,
    guest_email: email,
    host_name: supportCallHostDisplayName(hostSlug),
  });
}
