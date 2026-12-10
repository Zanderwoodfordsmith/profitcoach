import { NextResponse } from "next/server";
import { loadUnipileBusyForRange } from "@/lib/booking/unipileCalendar";
import { matchCalendarEvents } from "@/lib/clientRoster/calls";
import { callRange } from "@/lib/clientRoster/loadCalls";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * GET ?from&to — client calls found in the coach's own Google or Outlook
 * calendar. Everything else in the calendar stays on the server.
 */
export async function GET(request: Request) {
  const auth = await requireCoachRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const range = callRange(request);
  if (!range) return NextResponse.json({ error: "Pick a start and an end." }, { status: 400 });
  try {
    const [clients, profile, calendar] = await Promise.all([
      supabaseAdmin.from("contacts").select("id, full_name, email").eq("coach_id", auth.userId).eq("type", "client"),
      supabaseAdmin.from("profiles").select("full_name").eq("id", auth.userId).maybeSingle(),
      loadUnipileBusyForRange({ coachId: auth.userId, timeMin: range.from, timeMax: range.to }),
    ]);
    if (clients.error) throw new Error(clients.error.message);
    return NextResponse.json({
      calls: matchCalendarEvents(calendar.intervals, clients.data ?? [], (profile.data?.full_name as string | null) ?? null),
      connected: calendar.connected,
      failed: Boolean(calendar.calendar_error),
    });
  } catch (err) {
    console.error("coach/clients/calls/calendar GET:", err);
    return NextResponse.json({ error: "Your calendar didn't load." }, { status: 500 });
  }
}
