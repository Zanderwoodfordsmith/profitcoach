import { LAUNCH_SOPS } from "@/lib/activation/launchCalls";
import { loadUnipileCalendarPrefs } from "@/lib/booking/unipileCalendar";
import { SUPPORT_CALL_HOSTS } from "@/lib/support/supportCallHosts";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { eventTimeToIso, listUnipileCalendarEvents, type UnipileCalendarEvent } from "@/lib/unipile/calendars";

/**
 * One coach's one-to-one calls with BCA, for the Support details column (12 Dec 2026).
 * Zander's and Pam's calendars are the truth, so a call booked by hand shows and a moved or
 * deleted one is right. The bookings table fills in if a calendar can't be read.
 */
export type CallHost = { name: string; avatarUrl: string | null };

export type CoachCall = {
  id: string;
  /** "Kick-off" when it was one of the launch calls. */
  label: string | null;
  startsAt: string;
  /** Only the day is known. */
  dayOnly: boolean;
  endsAt: string | null;
  hosts: CallHost[];
  /** The coach's answer to the invite. */
  reply: "yes" | "no" | null;
  /** The recording, or Pam's notes. */
  link: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PAST_DAYS = 90;
const AHEAD_DAYS = 60;
const CACHE_MS = 5 * 60 * 1000;

type HostEvents = { from: number; to: number; events: UnipileCalendarEvent[] } | null;
/** Reading a calendar takes a few seconds and serves every coach, so keep it for five minutes. */
const cache = new Map<string, { at: number; events: Promise<HostEvents> }>();

async function readHostCalendar(hostId: string): Promise<HostEvents> {
  const prefs = await loadUnipileCalendarPrefs(hostId);
  if (!prefs?.unipile_account_id || !prefs.event_calendar_id) return null;
  const from = Date.now() - PAST_DAYS * DAY_MS;
  const to = Date.now() + AHEAD_DAYS * DAY_MS;
  const result = await listUnipileCalendarEvents({
    accountId: prefs.unipile_account_id,
    calendarId: prefs.event_calendar_id,
    start: new Date(from).toISOString(),
    end: new Date(to).toISOString(),
  });
  if (!result.ok) {
    console.warn("support calls calendar:", result.error);
    return null;
  }
  return { from, to, events: result.data ?? [] };
}

function hostEvents(hostId: string, fresh: boolean): Promise<HostEvents> {
  const hit = cache.get(hostId);
  if (hit && !fresh && Date.now() - hit.at < CACHE_MS) return hit.events;
  const events = readHostCalendar(hostId).catch((err) => {
    console.warn("support calls calendar:", err);
    return null;
  });
  cache.set(hostId, { at: Date.now(), events });
  // A failed read is tried again next time.
  void events.then((read) => {
    if (!read && cache.get(hostId)?.events === events) cache.delete(hostId);
  });
  return events;
}

function londonDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

export async function loadCoachCalls(input: {
  coachId: string | null;
  email: string | null;
  fullName: string | null;
  fresh: boolean;
}): Promise<{ calls: CoachCall[]; calendarsRead: boolean }> {
  const { data: hosts, error: hostError } = await supabaseAdmin
    .from("coaches")
    .select("id, slug")
    .in("slug", SUPPORT_CALL_HOSTS.map((h) => h.slug));
  if (hostError) throw new Error(hostError.message);

  const { data: faces } = await supabaseAdmin
    .from("profiles")
    .select("id, avatar_url")
    .in("id", (hosts ?? []).map((h) => h.id as string));
  const hostById = new Map<string, CallHost>(
    (hosts ?? []).map((row) => [
      row.id as string,
      {
        name: SUPPORT_CALL_HOSTS.find((h) => h.slug === row.slug)!.displayName,
        avatarUrl: (faces?.find((f) => f.id === row.id)?.avatar_url as string | null) ?? null,
      },
    ])
  );

  const emails = new Set<string>();
  if (input.email) emails.add(input.email.trim().toLowerCase());
  if (input.coachId) {
    const { data: aliases } = await supabaseAdmin
      .from("support_email_aliases")
      .select("email")
      .eq("profile_id", input.coachId);
    for (const alias of aliases ?? []) emails.add((alias.email as string).trim().toLowerCase());
  }
  // Coaches often book with another address: their full name counts too.
  const name = input.fullName?.trim().toLowerCase() ?? "";
  const fullName = name.includes(" ") ? name : null;

  const perHost = await Promise.all(
    (hosts ?? []).map(async (row) => {
      const host = hostById.get(row.id as string)!;
      const [read, booked] = await Promise.all([
        hostEvents(row.id as string, input.fresh),
        supabaseAdmin
          .from("bookings")
          .select("id, starts_at, ends_at, prospect_name, prospect_email, google_event_id")
          .eq("coach_id", row.id)
          .in("status", ["booked", "completed"]),
      ]);
      if (booked.error) throw new Error(booked.error.message);

      const calls: CoachCall[] = [];
      for (const event of read?.events ?? []) {
        const guests = event.attendees ?? [];
        if (event.is_cancelled || event.is_all_day || !guests.length) continue;
        const guest = guests.find((g) => emails.has(g.email?.trim().toLowerCase() ?? ""));
        if (!guest && !(fullName && event.title?.toLowerCase().includes(fullName))) continue;
        const startsAt = eventTimeToIso(event.start);
        if (!startsAt) continue;
        const reply = guest?.response_status;
        calls.push({
          id: event.id,
          label: null,
          startsAt,
          dayOnly: false,
          endsAt: eventTimeToIso(event.end),
          hosts: [host],
          reply: reply === "yes" || reply === "no" ? reply : null,
          link: null,
        });
      }
      for (const booking of booked.data ?? []) {
        const mine =
          emails.has((booking.prospect_email as string | null)?.trim().toLowerCase() ?? "") ||
          (fullName && (booking.prospect_name as string | null)?.trim().toLowerCase() === fullName);
        if (!mine) continue;
        const at = Date.parse(booking.starts_at as string);
        // The calendar covers this day: it's listed above, or it was deleted there.
        if (booking.google_event_id && read && at > read.from && at < read.to) continue;
        calls.push({
          id: booking.id as string,
          label: null,
          startsAt: booking.starts_at as string,
          dayOnly: false,
          endsAt: booking.ends_at as string | null,
          hosts: [host],
          reply: null,
          link: null,
        });
      }
      return { calls, read: Boolean(read) };
    })
  );

  // A call with both of us in it is on both calendars.
  const calls: CoachCall[] = [];
  for (const call of perHost.flatMap((h) => h.calls)) {
    const same = calls.find((c) => Date.parse(c.startsAt) === Date.parse(call.startsAt));
    if (!same) calls.push(call);
    else same.hosts.push(...call.hosts.filter((h) => !same.hosts.includes(h)));
  }

  if (input.coachId) {
    const { data: launch, error } = await supabaseAdmin
      .from("coach_launch_calls")
      .select("call, held_on, link, note")
      .eq("coach_id", input.coachId)
      .not("held_on", "is", null);
    if (error) throw new Error(error.message);
    for (const row of launch ?? []) {
      const label = LAUNCH_SOPS.find((c) => c.id === row.call)?.name.replace(/ call$/, "") ?? "Launch";
      const link = (row.link as string | null) ?? null;
      // Not in a calendar: the note starts with whoever ran it ("Pam, 62 minutes").
      const saidHost = [...hostById.values()].find((h) => (row.note as string | null)?.startsWith(h.name));
      const same = calls.find((c) => londonDay(c.startsAt) === row.held_on);
      if (same) Object.assign(same, { label, link });
      else
        calls.push({
          id: `launch-${row.call}`,
          label,
          startsAt: `${row.held_on}T12:00:00Z`,
          dayOnly: true,
          endsAt: null,
          hosts: saidHost ? [saidHost] : [],
          reply: null,
          link,
        });
    }
  }

  calls.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return { calls, calendarsRead: perHost.length > 0 && perHost.every((h) => h.read) };
}
