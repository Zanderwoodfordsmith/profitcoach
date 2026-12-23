import "server-only";

import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { AleadsError } from "@/lib/aleads/client";
import { FIND_LEADS_FOR_COACHES } from "@/lib/aleads/types";

type Access =
  | { ok: true; coachId: string; actorId: string; isAdmin: boolean }
  | { ok: false; response: NextResponse };

/** Signed-in coach (or an admin, acting as a coach or as themselves). Admins only until released. */
export async function requireFindLeadsAccess(request: Request): Promise<Access> {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return { ok: false, response: NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 }) };
  }
  if (!FIND_LEADS_FOR_COACHES && !auth.callerIsAdmin) {
    return { ok: false, response: NextResponse.json({ error: "Find Leads isn't open yet." }, { status: 403 }) };
  }
  return { ok: true, coachId: auth.userId, actorId: auth.callerId, isAdmin: auth.callerIsAdmin };
}

const STATUS: Record<AleadsError["kind"], number> = {
  no_key: 503,
  busy: 429,
  out_of_credits: 402,
  bad_request: 400,
  failed: 502,
};

export function findLeadsErrorResponse(e: unknown, fallback: string) {
  if (e instanceof AleadsError) {
    return NextResponse.json({ error: e.message, kind: e.kind }, { status: STATUS[e.kind] });
  }
  console.error("[find-leads]", e);
  return NextResponse.json({ error: e instanceof Error ? e.message : fallback }, { status: 500 });
}
