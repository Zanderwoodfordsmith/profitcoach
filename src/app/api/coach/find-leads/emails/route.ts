import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { EMAIL_LOOKUP_BATCH, findLeadsEmails, loadFindLeadsUsage } from "@/lib/aleads/server";

export const maxDuration = 120;

/** Emails for up to 25 people. The page sends bigger picks in batches. */
export async function POST(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length < 200)
    : [];
  if (!ids.length) return NextResponse.json({ error: "Pick some people first." }, { status: 400 });
  if (ids.length > EMAIL_LOOKUP_BATCH) {
    return NextResponse.json({ error: `Send ${EMAIL_LOOKUP_BATCH} at a time.` }, { status: 400 });
  }

  try {
    const { results, message } = await findLeadsEmails({
      coachId: access.coachId,
      actorId: access.actorId,
      ids,
    });
    const usage = await loadFindLeadsUsage(access.coachId, access.isAdmin);
    return NextResponse.json({ results, message, usage });
  } catch (e) {
    return findLeadsErrorResponse(e, "Couldn't get the emails.");
  }
}
