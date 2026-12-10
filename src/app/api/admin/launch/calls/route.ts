import { NextResponse } from "next/server";

import { isCallState, isLaunchCallId } from "@/lib/launch/launchCallMarks";
import { requireAdmin } from "@/lib/requireAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * Mark one of a coach's three launch calls (Admin → Coaches → Launch, Calls
 * columns, 9 Dec). Admin only. Send { coach_id, call, mark } where mark is
 * { state, on, link, note }, or mark: null to clear it.
 */
export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.error === "Server error." ? 500 : 401 });

  const body = (await request.json().catch(() => null)) as { coach_id?: unknown; call?: unknown; mark?: unknown } | null;
  const coachId = typeof body?.coach_id === "string" ? body.coach_id : "";
  if (!coachId) return NextResponse.json({ error: "Which coach?" }, { status: 400 });
  if (!isLaunchCallId(body?.call)) return NextResponse.json({ error: "Which call?" }, { status: 400 });

  if (body.mark === null) {
    const { error } = await supabaseAdmin.from("coach_launch_calls").delete().eq("coach_id", coachId).eq("call", body.call);
    if (error) {
      console.error("launch calls:", error.message);
      return NextResponse.json({ error: "Could not clear that." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  const mark = (body.mark ?? {}) as { state?: unknown; on?: unknown; link?: unknown; note?: unknown };
  if (!isCallState(mark.state)) return NextResponse.json({ error: "Held, partly held or booked?" }, { status: 400 });
  const on = typeof mark.on === "string" && mark.on ? mark.on : null;
  if (on && (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)))) return NextResponse.json({ error: "That isn't a day." }, { status: 400 });
  if (mark.state === "booked" && !on) return NextResponse.json({ error: "Pick the day it's booked for." }, { status: 400 });
  const link = typeof mark.link === "string" ? mark.link.trim().slice(0, 1000) : "";
  if (link && !/^(https?:\/\/|\/)/.test(link)) return NextResponse.json({ error: "The link should start with https://" }, { status: 400 });
  const note = typeof mark.note === "string" ? mark.note.trim().slice(0, 400) : "";

  const { error } = await supabaseAdmin.from("coach_launch_calls").upsert(
    {
      coach_id: coachId,
      call: body.call,
      state: mark.state,
      held_on: on,
      link: link || null,
      note: note || null,
      updated_at: new Date().toISOString(),
      updated_by: auth.userId,
    },
    { onConflict: "coach_id,call" }
  );
  if (error) {
    console.error("launch calls:", error.message);
    return NextResponse.json({ error: "Could not save that." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
