import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { findLeadsPhone, loadFindLeadsUsage } from "@/lib/aleads/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Pick a person first." }, { status: 400 });

  try {
    const result = await findLeadsPhone({ coachId: access.coachId, actorId: access.actorId, id });
    const usage = await loadFindLeadsUsage(access.coachId, access.isAdmin);
    return NextResponse.json({ ...result, usage });
  } catch (e) {
    return findLeadsErrorResponse(e, "Couldn't get the phone number.");
  }
}
