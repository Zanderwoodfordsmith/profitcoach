import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type RouteContext = { params: Promise<{ id: string; sessionId: string }> };

/** PATCH — update notes/title on a coaching session row, or move one that was planned here. */
export async function PATCH(request: Request, context: RouteContext) {
  const authCheck = await requireCoachRequest(request, { allowAdminSelf: true });
  if (authCheck.error || !authCheck.userId) {
    return NextResponse.json(
      { error: authCheck.error ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const { id: contactId, sessionId } = await context.params;
  if (!contactId?.trim() || !sessionId?.trim()) {
    return NextResponse.json({ error: "Missing ids." }, { status: 400 });
  }

  let body: { title?: string; notes?: string; startsAt?: string; endsAt?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string") {
    patch.title = body.title.trim().slice(0, 200) || "Coaching session";
  }
  if (typeof body.notes === "string") {
    patch.notes = body.notes;
  }
  const moving = body.startsAt !== undefined || body.endsAt !== undefined;
  if (moving) {
    const start = Date.parse(body.startsAt ?? "");
    const end = Date.parse(body.endsAt ?? "");
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return NextResponse.json({ error: "Pick a day and a time." }, { status: 400 });
    }
    patch.starts_at = new Date(start).toISOString();
    patch.ends_at = new Date(end).toISOString();
  }
  if (!Object.keys(patch).length) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  let update = supabaseAdmin
    .from("client_coaching_sessions")
    .update(patch)
    .eq("id", sessionId)
    .eq("contact_id", contactId)
    .eq("coach_id", authCheck.userId);
  // A booked call's time belongs to the booking, so only planned ones move.
  if (moving) update = update.eq("source", "manual");
  const { data, error } = await update
    .select("id, notes, title, starts_at, ends_at, source")
    .maybeSingle();

  if (error) {
    console.error("session PATCH:", error);
    return NextResponse.json(
      { error: "Unable to update session." },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  return NextResponse.json({ session: data });
}

/** DELETE — take out a call that was planned or logged here. Booked calls are cancelled where they were booked. */
export async function DELETE(request: Request, context: RouteContext) {
  const authCheck = await requireCoachRequest(request, { allowAdminSelf: true });
  if (authCheck.error || !authCheck.userId) {
    return NextResponse.json({ error: authCheck.error ?? "Unauthorized" }, { status: 401 });
  }
  const { id: contactId, sessionId } = await context.params;
  const { data, error } = await supabaseAdmin
    .from("client_coaching_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("contact_id", contactId)
    .eq("coach_id", authCheck.userId)
    .eq("source", "manual")
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("session DELETE:", error);
    return NextResponse.json({ error: "That didn't come off. Try again." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
