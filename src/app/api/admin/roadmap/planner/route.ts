import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getValidGoogleAccessToken, loadGoogleConnection } from "@/lib/booking/googleCalendar";
import { TEAM_MEMBERS } from "@/lib/roadmap/types";
import { canSeePersonal, jobHiddenFrom } from "@/lib/roadmap/personal";

export const runtime = "nodejs";

/** A meeting from the viewer's own Google Calendar (read only). */
export type PlannerEvent = {
  id: string;
  title: string;
  /** ISO date-time, or YYYY-MM-DD for all-day events. */
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function shiftDay(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The Planner (11 Dec): for the days from..to, the viewer's meetings from the
 * Google Calendar they connected in the app (bookings), the days repeating jobs
 * were ticked, and which team member the viewer is.
 */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to) || to < from) {
    return NextResponse.json({ error: "Pick the days to show." }, { status: 400 });
  }

  const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", auth.userId).maybeSingle();
  const fullName = ((profile?.full_name as string | null) ?? "").trim().toLowerCase();
  const me = TEAM_MEMBERS.find((m) => fullName.startsWith(m.toLowerCase())) ?? null;

  const { data: ticks } = await supabaseAdmin
    .from("roadmap_job_ticks")
    .select("job_id, on_date")
    .gte("on_date", from)
    .lte("on_date", to);

  let events: PlannerEvent[] = [];
  let calendar: "connected" | "none" | "error" = "none";
  const conn = auth.userId ? await loadGoogleConnection(auth.userId) : null;
  if (conn) {
    const token = await getValidGoogleAccessToken(auth.userId!);
    if (!token) calendar = "error";
    else {
      // A day either side, so time zones never drop an early or late meeting.
      const params = new URLSearchParams({
        timeMin: `${shiftDay(from, -1)}T00:00:00Z`,
        timeMax: `${shiftDay(to, 1)}T23:59:59Z`,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }).catch(() => null);
      if (!res?.ok) {
        console.error("planner calendar:", res?.status);
        calendar = "error";
      } else {
        calendar = "connected";
        const body = (await res.json()) as {
          items?: {
            id: string;
            status?: string;
            summary?: string;
            htmlLink?: string;
            start?: { dateTime?: string; date?: string };
            end?: { dateTime?: string; date?: string };
            attendees?: { self?: boolean; responseStatus?: string }[];
          }[];
        };
        events = (body.items ?? [])
          .filter((e) => e.status !== "cancelled")
          .filter((e) => !(e.attendees ?? []).some((a) => a.self && a.responseStatus === "declined"))
          .map((e) => ({
            id: e.id,
            title: e.summary?.trim() || "(No title)",
            start: e.start?.dateTime ?? e.start?.date ?? "",
            end: e.end?.dateTime ?? e.end?.date ?? "",
            allDay: !e.start?.dateTime,
            link: e.htmlLink ?? null,
          }))
          .filter((e) => e.start);
      }
    }
  }

  return NextResponse.json({ me, calendar, events, ticks: ticks ?? [] });
}

/** Tick or untick a repeating job for one day: { jobId, onDate, done }. */
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { jobId?: unknown; onDate?: unknown; done?: unknown } | null;
  const jobId = typeof body?.jobId === "string" && /^[0-9a-f-]{36}$/i.test(body.jobId) ? body.jobId : null;
  const onDate = typeof body?.onDate === "string" && DAY.test(body.onDate) ? body.onDate : null;
  if (!jobId || !onDate) return NextResponse.json({ error: "Which job and day?" }, { status: 400 });
  // A Personal job is Zander's alone, as everywhere else on the roadmap.
  const { data: job } = await supabaseAdmin.from("roadmap_jobs").select("project").eq("id", jobId).maybeSingle();
  if (!job || (await jobHiddenFrom(job as { project: string | null }, await canSeePersonal(auth.userId)))) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  const { error } = body?.done
    ? await supabaseAdmin.from("roadmap_job_ticks").upsert({ job_id: jobId, on_date: onDate })
    : await supabaseAdmin.from("roadmap_job_ticks").delete().eq("job_id", jobId).eq("on_date", onDate);
  if (error) {
    console.error("planner tick:", error.message);
    return NextResponse.json({ error: "That tick didn't save." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
