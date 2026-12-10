import type { ClientCall } from "@/lib/clientRoster/calls";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const MAX_RANGE_MS = 100 * 24 * 60 * 60 * 1000;

/** The from and to on a calls request, or null when they're missing, backwards or too far apart. */
export function callRange(request: Request): { from: string; to: string } | null {
  const params = new URL(request.url).searchParams;
  const from = Date.parse(params.get("from") ?? "");
  const to = Date.parse(params.get("to") ?? "");
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from || to - from > MAX_RANGE_MS) return null;
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

/** A coach's client calls that the app holds: planned here, or booked through a booking page. */
export async function loadClientCalls(coachId: string, range: { from: string; to: string }): Promise<ClientCall[]> {
  const [clients, sessions, bookings, ghl] = await Promise.all([
    supabaseAdmin.from("contacts").select("id").eq("coach_id", coachId).eq("type", "client"),
    supabaseAdmin
      .from("client_coaching_sessions")
      .select("id, contact_id, booking_id, ghl_appointment_id, starts_at, ends_at, source, notes")
      .eq("coach_id", coachId)
      .gte("starts_at", range.from)
      .lt("starts_at", range.to),
    supabaseAdmin
      .from("bookings")
      .select("id, contact_id, starts_at, ends_at")
      .eq("coach_id", coachId)
      .neq("status", "cancelled")
      .gte("starts_at", range.from)
      .lt("starts_at", range.to),
    supabaseAdmin
      .from("ghl_appointments")
      .select("id, contact_id, start_time, end_time, status_normalized")
      .eq("coach_id", coachId)
      .gte("start_time", range.from)
      .lt("start_time", range.to),
  ]);
  const failed = clients.error ?? sessions.error ?? bookings.error ?? ghl.error;
  if (failed) throw new Error(failed.message);

  const clientIds = new Set((clients.data ?? []).map((row) => row.id as string));
  const written = new Set<string>();
  const calls: ClientCall[] = [];
  for (const row of sessions.data ?? []) {
    const hasNotes = Boolean((row.notes as string | null)?.trim());
    if (row.source === "manual") {
      calls.push({ id: row.id, contactId: row.contact_id, startsAt: row.starts_at, endsAt: row.ends_at, source: "planned", hasNotes });
    } else if (hasNotes) {
      written.add((row.booking_id ?? row.ghl_appointment_id) as string);
    }
  }
  for (const row of bookings.data ?? []) {
    calls.push({ id: row.id, contactId: row.contact_id, startsAt: row.starts_at, endsAt: row.ends_at, source: "booked", hasNotes: written.has(row.id) });
  }
  for (const row of ghl.data ?? []) {
    if (row.status_normalized === "cancelled" || row.status_normalized === "noshow") continue;
    calls.push({ id: row.id, contactId: row.contact_id, startsAt: row.start_time, endsAt: row.end_time, source: "booked", hasNotes: written.has(row.id) });
  }
  return calls.filter((call) => clientIds.has(call.contactId));
}
