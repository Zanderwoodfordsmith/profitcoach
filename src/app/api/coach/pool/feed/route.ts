import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { loadOwnerFeed } from "@/lib/today/ownerFeed";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Recent LinkedIn posts by the owners asked about, a few people at a time.
 * Likes and comments on them go through /api/coach/today-plan/action.
 */
export async function POST(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) : [];
  try {
    return NextResponse.json(await loadOwnerFeed(auth.userId, ids));
  } catch (err) {
    console.error("owner feed:", err instanceof Error ? err.message : err);
    const message = err instanceof Error && /LinkedIn/.test(err.message) ? err.message : "Could not load their posts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
