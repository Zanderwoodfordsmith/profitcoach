import { NextResponse } from "next/server";
import { coachLeadLists } from "@/lib/salesNavigator/leadLists";
import { requireOutreachCoach } from "@/lib/unipile/requireOutreachCoach";

/** The coach's Sales Navigator lead lists, to pick one to import. Null when their LinkedIn can't show them yet. */
export async function GET(request: Request) {
  const auth = await requireOutreachCoach(request);
  if (auth.error || !auth.coachId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  try {
    return NextResponse.json({ lists: await coachLeadLists(auth.coachId) });
  } catch (err) {
    console.error("lead lists:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not load your lead lists." }, { status: 500 });
  }
}
